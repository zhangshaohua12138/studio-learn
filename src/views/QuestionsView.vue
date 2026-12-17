<script setup>
import { computed, onMounted, reactive, ref } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { api, QTYPE_LABELS } from '../api.js'
const emit = defineEmits(['unauthorized'])
const questions = ref([]); const courses = ref([]); const loading = ref(true)
const filterCourse = ref('')
const dialog = ref(false); const editingId = ref(''); const saving = ref(false)
const form = reactive({ courseId: '', type: 'single', title: '', optionsText: '', answerIndexes: '', explain: '' })
const filtered = computed(() => filterCourse.value ? questions.value.filter((q) => q.courseId === filterCourse.value) : questions.value)

function handleErr(e) { if (e.status === 401) emit('unauthorized'); else ElMessage.error(e.message) }
async function load() {
  loading.value = true
  try {
    const [q, c] = await Promise.all([api.listQuestions(), api.listCourses()])
    questions.value = q.questions; courses.value = c.courses
  } catch (e) { handleErr(e) } finally { loading.value = false }
}
function answerText(row) {
  return row.answer.map((id) => row.options.find((o) => o.id === id)?.label || '').filter(Boolean).join('；')
}
function openCreate() {
  editingId.value = ''
  Object.assign(form, { courseId: filterCourse.value || courses.value[0]?.id || '', type: 'single', title: '', optionsText: '', answerIndexes: '', explain: '' })
  dialog.value = true
}
function openEdit(row) {
  editingId.value = row.id
  const idx = row.answer.map((id) => row.options.findIndex((o) => o.id === id) + 1).join(',')
  Object.assign(form, {
    courseId: row.courseId, type: row.type, title: row.title,
    optionsText: row.type === 'judge' ? '' : row.options.map((o) => o.label).join('\n'),
    answerIndexes: idx, explain: row.explain || '',
  })
  dialog.value = true
}
async function save() {
  if (!form.courseId) return ElMessage.warning('请选择关联课程')
  if (!form.title.trim()) return ElMessage.warning('请填写题干')
  let options = []
  if (form.type === 'judge') options = [{ label: '正确' }, { label: '错误' }]
  else options = form.optionsText.split('\n').map((s) => s.trim()).filter(Boolean).map((label) => ({ label }))
  if (options.length < 2) return ElMessage.warning('至少填写 2 个选项（每行一个）')
  const idxs = form.answerIndexes.split(/[,，\s]+/).map((s) => Number(s)).filter((n) => n >= 1 && n <= options.length)
  if (!idxs.length) return ElMessage.warning('请填写正确答案序号，如 2 或 1,3')
  // 先不带 answer 保存拿到选项 id 太绕：用 answerLabels 让服务端匹配
  const payload = {
    courseId: form.courseId, type: form.type, title: form.title, options,
    answer: [], answerLabels: idxs.map((i) => options[i - 1].label), explain: form.explain,
  }
  saving.value = true
  try {
    if (editingId.value) await api.updateQuestion(editingId.value, payload)
    else await api.createQuestion(payload)
    ElMessage.success('题目已保存'); dialog.value = false; load()
  } catch (e) { ElMessage.error(e.message) } finally { saving.value = false }
}
async function remove(row) {
  try { await ElMessageBox.confirm('删除这道题？', '删除题目', { type: 'warning' }) } catch { return }
  try { await api.deleteQuestion(row.id); load() } catch (e) { ElMessage.error(e.message) }
}
onMounted(load)
</script>
<template>
  <el-card v-loading="loading" shadow="never" class="panel">
    <div class="toolbar">
      <b>随堂测验题库</b><span class="muted small">题目挂在课程下，学员学完可测验</span>
      <span class="spacer" />
      <el-select v-model="filterCourse" clearable placeholder="全部课程" style="width:240px">
        <el-option v-for="c in courses" :key="c.id" :label="c.title" :value="c.id" />
      </el-select>
      <el-button type="primary" @click="openCreate">新增题目</el-button>
    </div>
    <el-table :data="filtered" empty-text="暂无题目">
      <el-table-column label="题型" width="80"><template #default="{ row }"><el-tag>{{ QTYPE_LABELS[row.type] }}</el-tag></template></el-table-column>
      <el-table-column prop="title" label="题干" min-width="260" show-overflow-tooltip />
      <el-table-column prop="courseTitle" label="关联课程" min-width="160" show-overflow-tooltip />
      <el-table-column label="正确答案" min-width="140" show-overflow-tooltip><template #default="{ row }">{{ answerText(row) }}</template></el-table-column>
      <el-table-column label="操作" width="130" fixed="right">
        <template #default="{ row }">
          <el-button link type="primary" @click="openEdit(row)">编辑</el-button>
          <el-button link type="danger" @click="remove(row)">删除</el-button>
        </template>
      </el-table-column>
    </el-table>
    <el-dialog v-model="dialog" :title="editingId ? '编辑题目' : '新增题目'" width="min(640px, 94vw)">
      <el-form label-width="96px">
        <el-form-item label="关联课程">
          <el-select v-model="form.courseId" placeholder="选择课程" style="width:100%">
            <el-option v-for="c in courses" :key="c.id" :label="c.title" :value="c.id" />
          </el-select>
        </el-form-item>
        <el-form-item label="题型">
          <el-radio-group v-model="form.type">
            <el-radio value="single">单选</el-radio><el-radio value="multi">多选</el-radio><el-radio value="judge">判断</el-radio>
          </el-radio-group>
        </el-form-item>
        <el-form-item label="题干"><el-input v-model="form.title" type="textarea" :rows="2" maxlength="300" /></el-form-item>
        <el-form-item v-if="form.type !== 'judge'" label="选项">
          <el-input v-model="form.optionsText" type="textarea" :rows="4" placeholder="每行一个选项" />
        </el-form-item>
        <el-form-item label="正确答案">
          <el-input v-model="form.answerIndexes" :placeholder="form.type === 'judge' ? '填 1=正确，2=错误' : '填选项序号，如 2；多选如 1,3'" />
        </el-form-item>
        <el-form-item label="解析"><el-input v-model="form.explain" type="textarea" :rows="2" placeholder="可选，答题后展示" /></el-form-item>
      </el-form>
      <template #footer><el-button @click="dialog = false">取消</el-button><el-button type="primary" :loading="saving" @click="save">保存</el-button></template>
    </el-dialog>
  </el-card>
</template>
<style scoped>.panel { border-radius: 18px; }</style>
