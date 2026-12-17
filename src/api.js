/* 接口封装：相对路径，任意子路径部署可用。管理密钥只在登录时发服务端校验。 */
const TOKEN_KEY = 'studio-learn-session'
const STUDENT_KEY = 'studio-learn-student-session'

export function getToken() { try { return localStorage.getItem(TOKEN_KEY) || '' } catch { return '' } }
export function setToken(t) { try { t ? localStorage.setItem(TOKEN_KEY, t) : localStorage.removeItem(TOKEN_KEY) } catch {} }
export function getStudentToken() { try { return localStorage.getItem(STUDENT_KEY) || '' } catch { return '' } }
export function setStudentToken(t) { try { t ? localStorage.setItem(STUDENT_KEY, t) : localStorage.removeItem(STUDENT_KEY) } catch {} }

function apiUrl(path) { return new URL(`api/${path.replace(/^\/+/, '')}`, window.location.href).toString() }
export function appBaseUrl() {
  const url = new URL(window.location.href)
  url.hash = ''; url.search = ''
  url.pathname = url.pathname.replace(/index\.html$/, '')
  if (!url.pathname.endsWith('/')) url.pathname += '/'
  return url.toString()
}
export const studentUrl = () => `${appBaseUrl()}#/s`
export const boardUrl = () => `${appBaseUrl()}#/board`

export class ApiError extends Error {
  constructor(status, data) { super(data?.message || `请求失败（${status}）`); this.status = status; this.code = data?.code || ''; this.data = data || {} }
}

async function request(path, { method = 'GET', body, auth = 'admin' } = {}) {
  const headers = {}
  if (body !== undefined) headers['Content-Type'] = 'application/json'
  const token = auth === 'admin' ? getToken() : auth === 'student' ? getStudentToken() : ''
  if (token) headers.Authorization = `Bearer ${token}`
  let res
  try { res = await fetch(apiUrl(path), { method, headers, body: body !== undefined ? JSON.stringify(body) : undefined }) }
  catch { throw new ApiError(0, { message: '网络连接失败，请检查网络后重试。' }) }
  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    if (res.status === 401 && auth === 'admin') setToken('')
    if (res.status === 401 && auth === 'student') setStudentToken('')
    throw new ApiError(res.status, data)
  }
  return data
}

async function downloadCsv(path, fallback) {
  const res = await fetch(apiUrl(path), { headers: getToken() ? { Authorization: `Bearer ${getToken()}` } : {} })
  if (!res.ok) { const d = await res.json().catch(() => ({})); throw new ApiError(res.status, d) }
  const blob = await res.blob()
  const m = (res.headers.get('Content-Disposition') || '').match(/filename\*=UTF-8''([^;]+)/)
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a'); a.href = url; a.download = m ? decodeURIComponent(m[1]) : fallback
  document.body.appendChild(a); a.click(); a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export const api = {
  login: (key) => request('admin/login', { method: 'POST', body: { key }, auth: 'none' }),
  logout: () => request('admin/logout', { method: 'POST', body: {} }),
  me: () => request('admin/me'),
  dashboard: () => request('admin/dashboard'),
  getSettings: () => request('admin/settings'),
  saveSettings: (p) => request('admin/settings', { method: 'PUT', body: p }),
  listCategories: () => request('admin/categories'),
  createCategory: (p) => request('admin/categories', { method: 'POST', body: p }),
  updateCategory: (id, p) => request(`admin/categories/${id}`, { method: 'PUT', body: p }),
  deleteCategory: (id) => request(`admin/categories/${id}`, { method: 'DELETE' }),
  listCourses: () => request('admin/courses'),
  createCourse: (p) => request('admin/courses', { method: 'POST', body: p }),
  updateCourse: (id, p) => request(`admin/courses/${id}`, { method: 'PUT', body: p }),
  deleteCourse: (id) => request(`admin/courses/${id}`, { method: 'DELETE' }),
  listStudents: (q = '') => request(`admin/students${q ? `?q=${encodeURIComponent(q)}` : ''}`),
  createStudent: (p) => request('admin/students', { method: 'POST', body: p }),
  updateStudent: (id, p) => request(`admin/students/${id}`, { method: 'PUT', body: p }),
  deleteStudent: (id) => request(`admin/students/${id}`, { method: 'DELETE' }),
  importStudents: (text) => request('admin/students/import', { method: 'POST', body: { text } }),
  listQuestions: (courseId = '') => request(`admin/questions${courseId ? `?courseId=${courseId}` : ''}`),
  createQuestion: (p) => request('admin/questions', { method: 'POST', body: p }),
  updateQuestion: (id, p) => request(`admin/questions/${id}`, { method: 'PUT', body: p }),
  deleteQuestion: (id) => request(`admin/questions/${id}`, { method: 'DELETE' }),
  stats: () => request('admin/stats'),
  exportStats: () => downloadCsv('admin/stats/export.csv', '学习统计.csv'),
  // 学员端
  studentLogin: (name, phone) => request('student/login', { method: 'POST', body: { name, phone }, auth: 'none' }),
  studentHome: () => request('student/home', { auth: 'student' }),
  studentCourse: (id) => request(`student/courses/${id}`, { auth: 'student' }),
  heartbeat: (id) => request(`student/courses/${id}/heartbeat`, { method: 'POST', body: {}, auth: 'student' }),
  completeCourse: (id) => request(`student/courses/${id}/complete`, { method: 'POST', body: {}, auth: 'student' }),
  checkin: () => request('student/checkin', { method: 'POST', body: {}, auth: 'student' }),
  quiz: (id) => request(`student/courses/${id}/quiz`, { auth: 'student' }),
  submitQuiz: (id, answers) => request(`student/courses/${id}/quiz/submit`, { method: 'POST', body: { answers }, auth: 'student' }),
  ranking: () => request('public/ranking', { auth: 'none' }),
}

export const QTYPE_LABELS = { single: '单选', multi: '多选', judge: '判断' }
export function fmtDateTime(iso) {
  if (!iso) return '—'
  const d = new Date(iso); if (Number.isNaN(d.getTime())) return iso
  const p = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`
}
