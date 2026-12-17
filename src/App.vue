<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import LoginView from './views/LoginView.vue'
import AdminLayout from './layout/AdminLayout.vue'
import DashboardView from './views/DashboardView.vue'
import CoursesView from './views/CoursesView.vue'
import StudentsView from './views/StudentsView.vue'
import QuestionsView from './views/QuestionsView.vue'
import StatsView from './views/StatsView.vue'
import SettingsView from './views/SettingsView.vue'
import StudentView from './views/StudentView.vue'
import BoardView from './views/BoardView.vue'
import { api, getToken, setToken } from './api.js'

function parseRoute() {
  const hash = window.location.hash.replace(/^#\/?/, '')
  const parts = hash.split('/').filter(Boolean)
  if (parts[0] === 's') return { name: 'student' }
  if (parts[0] === 'board') return { name: 'board' }
  const pages = ['dashboard', 'courses', 'students', 'questions', 'stats', 'settings']
  return { name: pages.includes(parts[0]) ? parts[0] : 'dashboard' }
}
const route = ref(parseRoute())
const loggedIn = ref(Boolean(getToken()))
const TITLES = { dashboard: '工作台', courses: '课程管理', students: '学员名单', questions: '测验题库', stats: '统计报表', settings: '学习设置' }
const title = computed(() => TITLES[route.value.name] || '在线学习')
function onHash() { route.value = parseRoute() }
onMounted(() => window.addEventListener('hashchange', onHash))
onBeforeUnmount(() => window.removeEventListener('hashchange', onHash))
function navigate(page) {
  if (page === 'board') { window.open(`${window.location.pathname}#/board`, '_blank'); return }
  window.location.hash = `#/${page}`
}
async function logout() { try { await api.logout() } catch {} setToken(''); loggedIn.value = false }
function onUnauthorized() { setToken(''); loggedIn.value = false }
</script>
<template>
  <StudentView v-if="route.name === 'student'" />
  <BoardView v-else-if="route.name === 'board'" />
  <LoginView v-else-if="!loggedIn" @login="loggedIn = true" />
  <AdminLayout v-else :active="route.name" :title="title" @navigate="navigate" @logout="logout">
    <DashboardView v-if="route.name === 'dashboard'" @unauthorized="onUnauthorized" @navigate="navigate" />
    <CoursesView v-else-if="route.name === 'courses'" @unauthorized="onUnauthorized" />
    <StudentsView v-else-if="route.name === 'students'" @unauthorized="onUnauthorized" />
    <QuestionsView v-else-if="route.name === 'questions'" @unauthorized="onUnauthorized" />
    <StatsView v-else-if="route.name === 'stats'" @unauthorized="onUnauthorized" />
    <SettingsView v-else-if="route.name === 'settings'" @unauthorized="onUnauthorized" />
  </AdminLayout>
</template>
