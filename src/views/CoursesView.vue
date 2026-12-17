<script setup>
import { onMounted, reactive, ref } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { api } from '../api.js'
const emit = defineEmits(['unauthorized'])
const courses = ref([]); const categories = ref([]); const loading = ref(true)
const dialog = ref(false); const saving = ref(false); const editingId = ref('')
const catDialog = ref(false); const catForm = reactive({ name: '', sort: 1 }); const editingCatId = ref('')
const form = reactive({ categoryId: '', title: '', summary: '', content: '', videoUrl: '', attachUrl: '', minutes: 10, sort: 99, status: 'published' })

function handleErr(e) { if (e.status === 401) emit('unauthorized'); else ElMessage.error(e.message) }
async function load() {
  loading.value = true
  try {
    const [c, cat] = await Promise.all([api.listCourses(), api.listCategories()])
    courses.value = c.courses; categories.value = cat.categories
  } catch (e) { handleErr(e) } finally { loading.value = false }
}
function openCreate() {
  editingId.value = ''
  Object.assign(form, { categoryId: categories.value[0]?.id || '', title: '', summary: '', content: '', videoUrl: '', attachUrl: '', minutes: 10, sort: courses.value.length + 1, status: 'published' })
  dialog.value = true
}
function openEdit(row) {
  editingId.value = row.id
  Object.assign(form, { categoryId: row.categoryId, title: row.title, summary: row.summary, content: row.content, videoUrl: row.videoUrl, attachUrl: row.attachUrl, minutes: row.minutes, sort: row.sort, status: row.status })
  dialog.value = true
}
async function save() {
  if (!form.title.trim()) return ElMessage.warning('请填写课程标题')
  saving.value = true
  try {
    if (editingId.value) await api.updateCourse(editingId.value, { ...form })
    else await api.createCourse({ ...form })
    ElMessage.success('课程已保存'); dialog.value = false; load()
  } catch (e) { ElMessage.error(e.message) } finally { saving.value = false }
}
async function toggleStatus(row) {
  try { await api.updateCourse(row.id, { status: row.status === 'published' ? 'draft' : 'published' }); load() }
  catch (e) { ElMessage.error(e.message) }
}
async function remove(row) {
  try { await ElMessageBox.confirm(`删除课程「${row.title}」？其测验题一并删除，学员已计学时保留。`, '删除课程', { type: 'warning' }) } catch { return }
  try { await api.deleteCourse(row.id); ElMessage.success('已删除'); load() } catch (e) { ElMessage.error(e.message) }
}
function openCat(cat) {
  editingCatId.value = cat?.id || ''
  catForm.name = cat?.name || ''; catForm.sort = cat?.sort ?? categories.value.length + 1
  catDialog.value = true
}
async function saveCat() {
  if (!catForm.name.trim()) return ElMessage.warning('请填写专题名称')
  try {
    if (editingCatId.value) await api.updateCategory(editingCatId.value, { ...catForm })
    else await api.createCategory({ ...catForm })
    ElMessage.success('专题已保存'); catDialog.value = false; load()
  } catch (e) { ElMessage.error(e.message) }
}
async function removeCat(cat) {
  try { await ElMessageBox.confirm(`删除专题「${cat.name}」？专题下课程保留，变为未分类。`, '删除专题', { type: 'warning' }) } catch { return }
  try { await api.deleteCategory(cat.id); load() } catch (e) { ElMessage.error(e.message) }
}
onMounted(load)
</script>
<template>
  <div v-loading="loading">
    <el-card shadow="never" class="panel">
      <template #header><b>专题分类</b><el-button link type="primary" @click="openCat(null)">新建专题</el-button></template>
      <div class="cat-row">
        <el-tag v-for="cat in categories" :key="cat.id" closable class="cat-tag" @click="openCat(cat)" @close="removeCat(cat)">{{ cat.name }}</el-tag>
        <span v-if="!categories.length" class="muted">暂无专题，先新建一个。</span>
      </div>
    </el-card>
    <el-card shadow="never" class="panel">
      <div class="toolbar">
        <b>课程列表</b><span class="muted small">共 {{ courses.length }} 节</span>
        <span class="spacer" />
        <el-button type="primary" @click="openCreate">新建课程</el-button>
      </div>
      <el-table :data="courses" empty-text="暂无课程">
        <el-table-column prop="sort" label="排序" width="64" />
        <el-table-column prop="title" label="课程标题" min-width="200" show-overflow-tooltip />
        <el-table-column prop="categoryName" label="专题" width="130" />
        <el-table-column prop="minutes" label="学时(分钟)" width="100" />
        <el-table-column label="测验题" width="80"><template #default="{ row }">{{ row.questionCount }} 题</template></el-table-column>
        <el-table-column label="已完成人数" width="100"><template #default="{ row }">{{ row.completedCount }}</template></el-table-column>
        <el-table-column label="状态" width="90">
          <template #default="{ row }"><el-tag :type="row.status === 'published' ? 'success' : 'info'">{{ row.status === 'published' ? '已上架' : '草稿' }}</el-tag></template>
        </el-table-column>
        <el-table-column label="操作" width="210" fixed="right">
          <template #default="{ row }">
            <el-button link type="primary" @click="openEdit(row)">编辑</el-button>
            <el-button link type="primary" @click="toggleStatus(row)">{{ row.status === 'published' ? '下架' : '上架' }}</el-button>
            <el-button link type="danger" @click="remove(row)">删除</el-button>
          </template>
        </el-table-column>
      </el-table>
    </el-card>

    <el-dialog v-model="dialog" :title="editingId ? '编辑课程' : '新建课程'" width="min(760px, 94vw)">
      <el-form label-width="96px">
        <el-row :gutter="12">
          <el-col :span="14"><el-form-item label="课程标题"><el-input v-model="form.title" maxlength="120" /></el-form-item></el-col>
          <el-col :span="10"><el-form-item label="所属专题">
            <el-select v-model="form.categoryId" clearable placeholder="未分类" style="width:100%">
              <el-option v-for="cat in categories" :key="cat.id" :label="cat.name" :value="cat.id" />
            </el-select></el-form-item></el-col>
        </el-row>
        <el-form-item label="课程简介"><el-input v-model="form.summary" type="textarea" :rows="2" maxlength="500" /></el-form-item>
        <el-form-item label="图文内容"><el-input v-model="form.content" type="textarea" :rows="9" placeholder="粘贴学习材料正文，空行分段" /></el-form-item>
        <el-form-item label="视频链接"><el-input v-model="form.videoUrl" placeholder="https://…（可选，学员端点击观看）" /></el-form-item>
        <el-form-item label="附件链接"><el-input v-model="form.attachUrl" placeholder="https://…（可选，如文件下载地址）" /></el-form-item>
        <el-row :gutter="12">
          <el-col :span="8"><el-form-item label="学时(分钟)"><el-input-number v-model="form.minutes" :min="1" :max="600" /></el-form-item></el-col>
          <el-col :span="8"><el-form-item label="排序"><el-input-number v-model="form.sort" :min="0" :max="9999" /></el-form-item></el-col>
          <el-col :span="8"><el-form-item label="状态">
            <el-select v-model="form.status" style="width:100%"><el-option label="已上架" value="published" /><el-option label="草稿" value="draft" /></el-select>
          </el-form-item></el-col>
        </el-row>
      </el-form>
      <template #footer>
        <el-button @click="dialog = false">取消</el-button>
        <el-button type="primary" :loading="saving" @click="save">保存</el-button>
      </template>
    </el-dialog>

    <el-dialog v-model="catDialog" :title="editingCatId ? '编辑专题' : '新建专题'" width="min(440px, 92vw)">
      <el-form label-width="80px">
        <el-form-item label="名称"><el-input v-model="catForm.name" maxlength="60" /></el-form-item>
        <el-form-item label="排序"><el-input-number v-model="catForm.sort" :min="0" :max="9999" /></el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="catDialog = false">取消</el-button>
        <el-button type="primary" @click="saveCat">保存</el-button>
      </template>
    </el-dialog>
  </div>
</template>
<style scoped>
.panel { border-radius: 18px; margin-bottom: 16px; }
.cat-row { display: flex; flex-wrap: wrap; gap: 10px; align-items: center; min-height: 36px; }
.cat-tag { cursor: pointer; font-size: 14px; padding: 6px 12px; height: auto; white-space: nowrap; }
</style>
