<!-- src/views/DecisionHybrid.vue -->
<template>
    <div class="page">
      <h2 class="title">Hybrid 决策（离线/本地）</h2>
  
      <!-- 表单 -->
      <form class="card form" @submit.prevent="runHybrid">
        <div class="row">
          <label>公司名 *</label>
          <input v-model.trim="form.company" required placeholder="例如：Ecovacs" />
        </div>
  
        <div class="row">
          <label>研究报告（.docx/.txt/.md，可选）</label>
          <input type="file" accept=".docx,.txt,.text,.md" @change="onPickFile($event, 'research')" />
          <p v-if="files.research" class="tip">已选择：{{ files.research.name }}</p>
        </div>
  
        <div class="row">
          <label>情感结果（.xlsx/.csv，可选）</label>
          <input type="file" accept=".xlsx,.csv" @change="onPickFile($event, 'sentiment')" />
          <p v-if="files.sentiment" class="tip">已选择：{{ files.sentiment.name }}</p>
        </div>
  
        <div class="row">
          <label>情感列名（可选，默认自动识别）</label>
          <input v-model.trim="form.sentiment_col" placeholder="例如：sentiment 或 score" />
        </div>
  
        <div class="row">
          <label>模式</label>
          <div class="inline">
            <label><input type="radio" value="local" v-model="form.mode" /> local（Ollama）</label>
            <label class="ml"><input type="radio" value="live" v-model="form.mode" /> live（Gemini）</label>
          </div>
        </div>
  
        <div class="row actions">
          <button class="btn primary" type="submit" :disabled="loading">
            {{ loading ? '运行中…' : '运行 Hybrid 决策' }}
          </button>
          <button class="btn ghost" type="button" :disabled="loading" @click="resetAll">
            重置
          </button>
        </div>
  
        <p v-if="error" class="error">⚠ {{ error }}</p>
      </form>
  
      <!-- 结果 -->
      <div v-if="result" class="card result">
        <div class="toolbar">
          <div class="tabs">
            <button :class="{active: tab==='report'}" @click="tab='report'">报告</button>
            <button :class="{active: tab==='json'}" @click="tab='json'">原始 JSON</button>
          </div>
          <div class="tools">
            <button class="btn small" @click="downloadJson">下载 JSON</button>
            <button class="btn small" @click="downloadReport" :disabled="!hasReport">下载报告</button>
          </div>
        </div>
  
        <!-- 报告视图 -->
        <section v-show="tab==='report'">
          <div v-if="sanitizedReportHtml" class="prose" v-html="sanitizedReportHtml"></div>
          <pre v-else class="pre" v-text="plainReportText || '无可读版报告，后端未返回 report_html/report_text 或 human_summary_*。'"/>
        </section>
  
        <!-- JSON 视图 -->
        <section v-show="tab==='json'">
          <pre class="pre">{{ prettyJson }}</pre>
        </section>
      </div>
    </div>
  </template>
  
  <script setup>
  import { ref, computed } from 'vue'
  import axios from 'axios'
  import DOMPurify from 'dompurify'
  
  /** 兼容 Vite(vite env) 和 vue-cli(process.env) 的 API 基址获取 */
  function getApiBase () {
    let base

  // Vite: 优先读取 VITE_API_BASE
  try {
    if (typeof import.meta !== 'undefined' &&
        import.meta.env &&
        import.meta.env.VITE_API_BASE) {
      base = import.meta.env.VITE_API_BASE
    }
  } catch (_) {
    /* ignore */
  }

  // vue-cli/webpack: 退回读取 VUE_APP_API_BASE
  if (!base && typeof process !== 'undefined' && process.env && process.env.VUE_APP_API_BASE) {
    base = process.env.VUE_APP_API_BASE
  }

  // 默认 /api/v1，去掉尾部斜杠避免拼接出 //decision/run
  return (base || '/api/v1').replace(/\/$/, '')
}
  const API_BASE = getApiBase()

// ⚠️ 根据你的后端路由来定：
// 1) 如果是 POST /api/v1/decision/run
  const RUN_URL = `${API_BASE}/decision/run`
// 2) 如果是 POST /api/v1/decision/hybrid_offline
// const RUN_URL = `${API_BASE}/decision/hybrid_offline`
  const form = ref({
    company: '',
    mode: 'local',
    sentiment_col: '',
  })
  
  const files = ref({
    research: null,
    sentiment: null,
  })
  
  const result  = ref(null)
  const loading = ref(false)
  const error   = ref('')
  const tab     = ref('report')
  
  function onPickFile (e, key) {
  const file = e.target?.files?.[0] || null
  files.value[key] = file
  console.log('[picked]', key, file && `${file.name} (${file.type}, ${file.size}B)`)
}
  
  function resetAll() {
    form.value = { company: '', mode: 'local', sentiment_col: '' }
    files.value = { research: null, sentiment: null }
    result.value = null
    error.value = ''
    tab.value = 'report'
  }
  
  async function runHybrid () {
  error.value = ''
  if (!form.value.company) { error.value = '请填写公司名'; return }

  const fd = new FormData()
  fd.append('company', form.value.company)
  fd.append('mode', form.value.mode)

  // 关键：告诉后端要走 Hybrid 离线管线
  fd.append('source', 'hybrid_offline')

  if (form.value.sentiment_col) {
    fd.append('sentiment_col', form.value.sentiment_col)
  }
  if (files.value.research instanceof File) {
    fd.append('research_file', files.value.research, files.value.research.name)
  }
  if (files.value.sentiment instanceof File) {
    fd.append('sentiment_file', files.value.sentiment, files.value.sentiment.name)
  }

  // 提交前把 FormData 打印出来，便于你在 Console 里核对
  for (const [k, v] of fd.entries()) {
    console.log('FD =>', k, v instanceof File ? `${v.name} (${v.type}, ${v.size}B)` : v)
  }

  loading.value = true
  try {
    const { data } = await axios.post(RUN_URL, fd, {
      // 很重要：不要手写 Content-Type，交给浏览器加 boundary
      timeout: 1000 * 60 * 10,
      transformRequest: x => x, // 明确不做 JSON 序列化
    })
    result.value = data
    tab.value = (sanitizedReportHtml.value || plainReportText.value) ? 'report' : 'json'
  } catch (e) {
    console.error(e)
    error.value = parseAxiosError(e)
  } finally {
    loading.value = false
  }
}
  
  function parseAxiosError(e) {
    if (e?.response?.data?.detail) return e.response.data.detail
    if (e?.response?.status) return `请求失败：HTTP ${e.response.status}`
    return '请求失败，请检查后端服务是否已启动，或查看浏览器控制台日志。'
  }
  
  // 兼容 report_* 与 human_summary_*
  const hasReport = computed(() => !!(
    result.value?.report_html ||
    result.value?.human_summary_html ||
    result.value?.report_text ||
    result.value?.human_summary_text
  ))
  
  const sanitizedReportHtml = computed(() => {
    const html = result.value?.report_html || result.value?.human_summary_html || ''
    return html ? DOMPurify.sanitize(html) : ''
  })
  
  const plainReportText = computed(() =>
    result.value?.report_text || result.value?.human_summary_text || ''
  )
  
  const prettyJson = computed(() => result.value ? JSON.stringify(result.value, null, 2) : '')
  
  function downloadJson() {
    if (!result.value) return
    const blob = new Blob([JSON.stringify(result.value, null, 2)], { type: 'application/json;charset=utf-8' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `${form.value.company || 'decision'}-result.json`
    a.click()
    URL.revokeObjectURL(a.href)
  }
  
  function downloadReport() {
    if (!hasReport.value) return
    const isHtml = !!(result.value.report_html || result.value.human_summary_html)
    const content = isHtml
      ? (result.value.report_html || result.value.human_summary_html)
      : (result.value.report_text || result.value.human_summary_text)
    const mime = isHtml ? 'text/html;charset=utf-8' : 'text/plain;charset=utf-8'
    const ext  = isHtml ? 'html' : 'txt'
    const blob = new Blob([content], { type: mime })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `${form.value.company || 'decision'}-report.${ext}`
    a.click()
    URL.revokeObjectURL(a.href)
  }
  </script>
  
  <style scoped>
  .page { padding: 16px; }
  .title { font-size: 20px; font-weight: 600; margin-bottom: 12px; }
  
  .card {
    background: #fff;
    border: 1px solid #e5e7eb;
    border-radius: 12px;
    padding: 16px;
    margin-bottom: 16px;
  }
  
  .form .row { display: grid; grid-template-columns: 160px 1fr; gap: 12px; align-items: center; margin-bottom: 12px; }
  .form .row > label { color:#374151; font-weight: 500; }
  .form input[type="text"], .form input:not([type]) , .form input[type="file"], .form input {
    width: 100%; border:1px solid #d1d5db; border-radius: 8px; padding: 8px 10px; outline: none;
  }
  .inline { display:flex; align-items:center; gap: 16px; }
  .inline .ml { margin-left: 16px; }
  
  .actions { grid-template-columns: 1fr 1fr; }
  .actions .btn { width: fit-content; }
  
  .btn {
    border: 1px solid #d1d5db; border-radius: 10px; padding: 8px 14px; background: #fff; cursor: pointer;
  }
  .btn.primary { background:#111827; color:#fff; border-color:#111827; }
  .btn.ghost   { background:#fff; color:#111827; }
  .btn.small   { padding: 6px 10px; font-size: 12px; }
  
  .tip { color:#6b7280; font-size: 12px; margin-top: 6px; grid-column: span 2; }
  .error { color:#b91c1c; margin-top: 8px; grid-column: span 2; }
  
  .result .toolbar { display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px; }
  .tabs { display:flex; gap:8px; }
  .tabs button { padding:6px 12px; border:1px solid #d1d5db; background:#fff; border-radius:8px; cursor:pointer; }
  .tabs button.active { background:#111827; color:#fff; border-color:#111827; }
  
  .pre {
    white-space: pre-wrap;
    background: #0b1020;
    color: #eaeefc;
    padding: 16px;
    border-radius: 10px;
    line-height: 1.6;
    font-size: 13px;
  }
  
  /* 简易的可读排版 */
  .prose { color:#111827; line-height:1.75; }
  .prose h1,.prose h2,.prose h3 { margin: .8em 0 .4em; }
  .prose p { margin: .6em 0; }
  .prose b,.prose strong { font-weight: 600; }
  </style>
  