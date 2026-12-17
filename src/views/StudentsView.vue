<script setup>
import { onMounted, reactive, ref } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { api } from '../api.js'
const emit = defineEmits(['unauthorized'])
const students = ref([]); const loading = ref(true); const q = ref('')
const dialog = ref(false); const editingId = ref(''); const saving = ref(false)
const form = reactive({ name: '', org: '', phone: '' })
const importDialog = ref(false); const importText = ref(''); const importing = ref(false)

function handleErr(e) { if (e.status === 401) emit('unauthorized'); else ElMessage.error(e.message) }
async function load() {
  loading.value = true
  try { students.value = (await api.listStudents(q.value)).students } catch (e) { handleErr(e) } finally { loading.value = false }
}
function openCreate() { editingId.value = ''; Object.assign(form, { name: '', org: '', phone: '' }); dialog.value = true }
function openEdit(row) { editingId.value = row.id; Object.assign(form, { name: row.name, org: row.org, phone: row.phone }); dialog.value = true }
async function save() {
  saving.value = true
  try {
    if (editingId.value) await api.updateStudent(editingId.value, { ...form })
    else await api.createStudent({ ...form })
    ElMessage.success('学员已保存'); dialog.value = false; load()
  } catch (e) { ElMessage.error(e.message) } finally { saving.value = false }
}
async function remove(row) {
  try { await ElMessageBox.confirm(`删除学员「${row.name}」？其学习记录一并删除。`, '删除学员', { type: 'warning' }) } catch { return }
  try { await api.deleteStudent(row.id); load() } catch (e) { ElMessage.error(e.message) }
}
async function doImport() {
  if (!importText.value.trim()) return ElMessage.warning('请粘贴名单')
  importing.value = true
  try {
    const d = await api.importStudents(importText.value)
    ElMessage.success(`导入完成：新增 ${d.added} 人，跳过 ${d.skipped} 行，名单共 ${d.total} 人`)
    if (d.errors?.length) ElMessage.warning(d.errors.join('；'))
    importDialog.value = false; importText.value = ''; load()
  } catch (e) { ElMessage.error(e.message) } finally { importing.value = false }
}
onMounted(load)
</script>
<template>
  <el-card v-loading="loading" shadow="never" class="panel">
    <div class="toolbar">
      <b>学员名单</b><span class="muted small">学员用姓名+手机号登录，无需密码</span>
      <span class="spacer" />
      <el-input v-model="q" placeholder="搜姓名/单位/手机号" clearable style="width:220px" @keyup.enter="load" @clear="load" />
      <el-button @click="load">搜索</el-button>
      <el-button @click="importDialog = true">批量导入</el-button>
      <el-button type="primary" @click="openCreate">新增学员</el-button>
    </div>
    <el-table :data="students" empty-text="暂无学员，请导入名单">
      <el-table-column prop="name" label="姓名" width="120" />
      <el-table-column prop="org" label="单位" min-width="160" show-overflow-tooltip />
      <el-table-column prop="phone" label="手机号" width="140" />
      <el-table-column label="总学时(分钟)" width="110"><template #default="{ row }">{{ row.stats.totalMinutes }}</template></el-table-column>
      <el-table-column label="完成课程" width="100"><template #default="{ row }">{{ row.stats.completedCourses }}/{{ row.stats.totalCourses }}</template></el-table-column>
      <el-table-column label="打卡天数" width="90"><template #default="{ row }">{{ row.stats.checkinDays }}</template></el-table-column>
      <el-table-column label="操作" width="130" fixed="right">
        <template #default="{ row }">
          <el-button link type="primary" @click="openEdit(row)">编辑</el-button>
          <el-button link type="danger" @click="remove(row)">删除</el-button>
        </template>
      </el-table-column>
    </el-table>
    <el-dialog v-model="dialog" :title="editingId ? '编辑学员' : '新增学员'" width="min(460px, 92vw)">
      <el-form label-width="80px">
        <el-form-item label="姓名"><el-input v-model="form.name" maxlength="50" /></el-form-item>
        <el-form-item label="单位"><el-input v-model="form.org" maxlength="80" /></el-form-item>
        <el-form-item label="手机号"><el-input v-model="form.phone" maxlength="20" /></el-form-item>
      </el-form>
      <template #footer><el-button @click="dialog = false">取消</el-button><el-button type="primary" :loading="saving" @click="save">保存</el-button></template>
    </el-dialog>
    <el-dialog v-model="importDialog" title="批量导入学员" width="min(620px, 94vw)">
      <p class="muted small">每行一人：姓名,单位,手机号（也支持制表符/中文逗号分隔，可从 Excel 直接粘贴）。手机号重复自动跳过。</p>
      <el-input v-model="importText" type="textarea" :rows="10" placeholder="张三,办公室,13800000001&#10;李四,业务科,13800000002" />
      <template #footer><el-button @click="importDialog = false">取消</el-button><el-button type="primary" :loading="importing" @click="doImport">导入</el-button></template>
    </el-dialog>
  </el-card>
</template>
<style scoped>.panel { border-radius: 18px; }</style>
