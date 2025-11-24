<template>
  <div class="sentiment-analysis-page">
    <h2 style="font-weight: 600">情感分析</h2>

    <!-- 上传文件按钮 -->
    <a-upload
      :before-upload="() => false"
      accept=".txt,.csv,.xlsx"
      @change="handleFile"
    >
      <a-button type="primary">上传评论文件</a-button>
    </a-upload>

    <!-- 预览区域 -->
    <div v-if="previewList.length" class="preview-box">
      <h3>预览前 {{ previewList.length }} 条评论：</h3>

      <a-list
        bordered
        size="small"
        :data-source="previewList"
        :renderItem="item => item"
        style="max-height: 240px; overflow-y: auto"
      />

      <p style="margin-top: 10px; color: #888;">
        总评论数量：{{ comments.length }} 条（已去重 & 清洗）
      </p>
    </div>

    <a-button
      type="primary"
      :disabled="comments.length === 0"
      style="margin-top: 16px"
      @click="startAnalysis"
    >
      开始分析
    </a-button>

    <!-- Excel 评论列选择弹窗 -->
    <a-modal
      v-model:open="showColumnPicker"
      title="请选择 Excel 评论所在列"
      okText="确定"
      cancelText="取消"
      @ok="applySelectedColumn"
    >
      <p>系统检测到 Excel 文件，请选择评论所在列：</p>

      <a-select
        v-model:value="selectedColumnIndex"
        style="width: 250px"
      >
        <a-select-option
          v-for="(col, idx) in excelColumns"
          :key="idx"
          :value="idx"
        >
          {{ col }}
        </a-select-option>
      </a-select>

      <p style="margin-top: 12px; color: #999;">
        选择正确列后点击“确定”
      </p>
    </a-modal>
  </div>
</template>


<script setup>
import { ref } from 'vue'
import * as XLSX from 'xlsx'
import { message } from 'ant-design-vue'

/* ------------------------------------------
   响应式数据
------------------------------------------- */
const comments = ref([])        // 最终清洗后的评论数组
const previewList = ref([])     // 预览列表

// Excel 相关
const excelRows = ref([])
const excelColumns = ref([])
const selectedColumnIndex = ref(0)
const showColumnPicker = ref(false)

/* ------------------------------------------
   Emoji & 控制字符清洗函数
------------------------------------------- */
function cleanText(text) {
  if (!text) return ''
  return String(text)
    // Emoji
    .replace(
      /([\u2700-\u27BF]|[\uE000-\uF8FF]|\uD83C[\uDC00-\uDFFF]|\uD83D[\uDC00-\uDFFF]|\uD83E[\uDD00-\uDEFF])/g,
      ''
    )
    // 控制字符
    .replace(/[\u0000-\u001F\u007F-\u009F]/g, '')
    .trim()
}

/* ------------------------------------------
   Excel 评论列自动识别
------------------------------------------- */
function guessCommentColumn(rows) {
  if (!rows.length) return 0
  const colCount = Math.max(...rows.map(r => r.length))

  let bestCol = 0
  let bestScore = -999

  for (let c = 0; c < colCount; c++) {
    let score = 0
    for (let r = 0; r < rows.length; r++) {
      const text = String(rows[r][c] || '')

      if (text.match(/[\u4e00-\u9fa5]/)) score += 2
      if (text.match(/[a-zA-Z]/)) score += 1
      if (text.match(/\d{4}/)) score -= 2
      if (text.match(/http|www/)) score -= 3
    }
    if (score > bestScore) {
      bestScore = score
      bestCol = c
    }
  }
  return bestCol
}

/* ------------------------------------------
   TXT/CSV 解析
------------------------------------------- */
function parseTextFile(content) {
  const texts = content
    .split(/\r?\n/)
    .map(t => cleanText(t))
    .filter(t => t.length > 0)

  const unique = [...new Set(texts)]
  comments.value = unique.map(t => ({ text: t }))
  previewList.value = unique.slice(0, 20)
}

/* ------------------------------------------
   文件处理入口
------------------------------------------- */
function handleFile(info) {
  const file = info.file.originFileObj
  const name = file.name.toLowerCase()

  // TXT / CSV
  if (name.endsWith('.txt') || name.endsWith('.csv')) {
    const reader = new FileReader()
    reader.onload = () => parseTextFile(reader.result)
    reader.readAsText(file, 'utf-8')
    return
  }

  // Excel
  if (name.endsWith('.xlsx')) {
    const reader = new FileReader()
    reader.onload = () => {
      const workbook = XLSX.read(reader.result, { type: 'binary' })
      const sheet = workbook.Sheets[workbook.SheetNames[0]]
      const rows = XLSX.utils.sheet_to_json(sheet, { header: 1 })

      excelRows.value = rows
      excelColumns.value = rows[0].map((_, i) => `列 ${i + 1}`)

      selectedColumnIndex.value = guessCommentColumn(rows)
      showColumnPicker.value = true
    }
    reader.readAsBinaryString(file)
    return
  }

  message.error('不支持的文件格式')
}

/* ------------------------------------------
   Excel 用户确认列
------------------------------------------- */
function applySelectedColumn() {
  const col = selectedColumnIndex.value
  const texts = excelRows.value
    .map(r => cleanText(r[col]))
    .filter(t => t && t.length > 0)

  const unique = [...new Set(texts)]
  comments.value = unique.map(t => ({ text: t }))
  previewList.value = unique.slice(0, 20)

  showColumnPicker.value = false
}

/* ------------------------------------------
   点击 “开始分析”
<template>
  <div class="sentiment-analysis-page">
    <h2>情感分析</h2>

    <a-card style="margin-top: 20px;">
      <p>上传评论文件（TXT / CSV / XLSX），系统将自动识别评论列，并提供预览。</p>

      <!-- 上传按钮 -->
      <a-upload
        :before-upload="handleUpload"
        :show-upload-list="false"
      >
        <a-button type="primary">上传评论文件</a-button>
      </a-upload>

      <!-- 若识别到列，让用户选择列 -->
      <div v-if="columns.length > 0" style="margin-top: 20px;">
        <p><b>请选择评论列：</b></p>
        <a-select
          v-model:value="selectedColumn"
          style="width: 240px"
        >
          <a-select-option v-for="col in columns" :key="col" :value="col">
            {{ col }}
          </a-select-option>
        </a-select>
      </div>

      <!-- 数据预览表格 -->
      <div v-if="previewData.length > 0" style="margin-top: 20px;">
        <p><b>预览前 20 条内容：</b></p>

        <a-table
          :dataSource="previewData"
          :columns="previewColumns"
          rowKey="__id"
          bordered
          size="small"
          :pagination="false"
        />
      </div>

      <!-- 开始分析 -->
      <a-button
        type="primary"
        style="margin-top: 20px;"
        @click="startAnalysis"
        :disabled="cleanedComments.length === 0"
      >
        开始分析
      </a-button>
    </a-card>
  </div>
</template>

<script setup>
import { ref, watch } from "vue";   // ✅ 必须加入 watch
import * as XLSX from "xlsx";
import { message } from "ant-design-vue";

/* --------------------------
   主要响应式变量
--------------------------- */
const rawData = ref([]);              // 原始全部数据
const cleanedComments = ref([]);      // 清洗后的评论内容
const columns = ref([]);              // 表头列
const selectedColumn = ref(null);     // 用户选择的评论列
const previewData = ref([]);          // 表格预览（前20条）

/* 表格结构 */
const previewColumns = [
  { title: "评论内容", dataIndex: "text", key: "text" }
];

/* --------------------------
   工具函数：清洗文本（去 Emoji / 空白）
--------------------------- */
const removeEmoji = (text) => {
  if (!text) return "";
  return text.replace(
    /([\u2700-\u27BF]|[\u1F300-\u1F6FF]|[\u1F900-\u1F9FF]|[\uFE00-\uFE0F]|[\u1F100-\u1F1FF])/g,
    ""
  );
};

/* --------------------------
   上传文件（统一入口）
--------------------------- */
const handleUpload = (file) => {
  const ext = file.name.split(".").pop().toLowerCase();

  if (ext === "txt") {
    readTxt(file);
  } else if (ext === "csv") {
    readCSV(file);
  } else if (ext === "xlsx" || ext === "xls") {
    readExcel(file);
  } else {
    message.error("文件格式不支持，请上传 TXT / CSV / Excel");
  }

  return false; // 阻止自动上传到服务器
};

/* --------------------------
   TXT 读取
--------------------------- */
const readTxt = (file) => {
  const reader = new FileReader();
  reader.onload = (e) => {
    const lines = e.target.result.split("\n").map(l => l.trim()).filter(Boolean);

    rawData.value = lines;
    columns.value = ["text"];
    selectedColumn.value = "text";

    updatePreview(lines);
  };
  reader.readAsText(file, "utf-8");
};

/* --------------------------
   CSV 读取
--------------------------- */
const readCSV = (file) => {
  const reader = new FileReader();
  reader.onload = (e) => {
    const wb = XLSX.read(e.target.result, { type: "binary" });
    const sheet = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { defval: "" });

    parseStructuredData(sheet);
  };
  reader.readAsBinaryString(file);
};

/* --------------------------
   Excel 读取
--------------------------- */
const readExcel = (file) => {
  const reader = new FileReader();
  reader.onload = (e) => {
    const data = new Uint8Array(e.target.result);
    const wb = XLSX.read(data, { type: "array" });
    const sheet = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { defval: "" });

    parseStructuredData(sheet);
  };
  reader.readAsArrayBuffer(file);
};

/* --------------------------
   结构化文件统一处理
--------------------------- */
const parseStructuredData = (sheet) => {
  if (!sheet || sheet.length === 0) {
    message.error("文件为空或无法读取");
    return;
  }

  rawData.value = sheet;
  columns.value = Object.keys(sheet[0]);
  selectedColumn.value = columns.value[0];

  updatePreview(sheet.map(r => r[selectedColumn.value]));
};

/* --------------------------
   更新预览区
--------------------------- */
const updatePreview = (records) => {
  previewData.value = records.slice(0, 20).map((text, idx) => ({
    __id: idx,
    text: removeEmoji(String(text))
  }));
};

/* 当用户选择列变化时自动更新预览 */
watch(selectedColumn, () => {
  if (rawData.value.length > 0 && typeof rawData.value[0] === "object") {
    updatePreview(rawData.value.map(r => r[selectedColumn.value]));
  }
});

/* --------------------------
   数据清洗 + 去重
--------------------------- */
const startAnalysis = () => {
  let list = [];

  if (typeof rawData.value[0] === "string") {
    list = rawData.value;
  } else {
    if (!selectedColumn.value) {
      return message.error("请选择评论列！");
    }
    list = rawData.value.map(r => r[selectedColumn.value]);
  }

  list = list
    .map(t => removeEmoji(String(t).trim()))
    .filter(t => t.length > 0);

  list = Array.from(new Set(list)); // 去重

  cleanedComments.value = list;

  message.success(`成功提取 ${list.length} 条评论！`);

  console.log("Cleaned comments:", cleanedComments.value);
};
</script>

<style scoped>
.sentiment-analysis-page {
  padding: 20px;
}
</style>

