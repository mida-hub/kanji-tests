/* Kanji Test Editor & Vertical-Writing Print Preview */

const state = {
  tests: [],
  currentId: null,
  data: null,
  dirty: false,
};

const CIRCLED_NUMS = [
  "①", "②", "③", "④", "⑤", "⑥", "⑦", "⑧", "⑨", "⑩",
  "⑪", "⑫", "⑬", "⑭", "⑮", "⑯", "⑰", "⑱", "⑲", "⑳",
];

// DOM elements
const els = {
  testSelect: document.getElementById("test-select"),
  btnReload: document.getElementById("btn-reload"),
  btnNew: document.getElementById("btn-new"),
  btnSave: document.getElementById("btn-save"),
  btnPrint: document.getElementById("btn-print"),
  btnDelete: document.getElementById("btn-delete"),
  btnJson: document.getElementById("btn-json"),
  saveStatus: document.getElementById("save-status"),

  inputTitle: document.getElementById("input-title"),
  inputGrade: document.getElementById("input-grade"),
  inputDate: document.getElementById("input-date"),
  inputKanjiList: document.getElementById("input-kanji-list"),

  readingList: document.getElementById("reading-list"),
  writingList: document.getElementById("writing-list"),
  btnAddReading: document.getElementById("btn-add-reading"),
  btnAddWriting: document.getElementById("btn-add-writing"),

  optOrientation: document.getElementById("opt-orientation"),
  optFontsize: document.getElementById("opt-fontsize"),
  optCrosshair: document.getElementById("opt-crosshair"),
  dynamicPageStyle: document.getElementById("dynamic-page-style"),
  testSheets: document.getElementById("test-sheets"),

  jsonModal: document.getElementById("json-modal"),
  jsonTextarea: document.getElementById("json-textarea"),
  jsonError: document.getElementById("json-error"),
  btnJsonClose: document.getElementById("btn-json-close"),
  btnJsonCopy: document.getElementById("btn-json-copy"),
  btnJsonApply: document.getElementById("btn-json-apply"),
};

/* =========================================================
   API helpers
   ========================================================= */
async function apiFetch(url, options = {}) {
  const res = await fetch(url, {
    headers: { "Content-Type": "application/json" },
    ...options,
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(body.error || `HTTP ${res.status}`);
  }
  return body;
}

async function loadTestList(selectId = null) {
  const { tests } = await apiFetch("/api/tests");
  state.tests = tests;
  renderTestSelector();

  if (tests.length === 0) {
    state.currentId = null;
    state.data = createBlankTest();
    setDirty(false, "テストがありません（「新規作成」または agy で生成してください）");
    renderAll();
    return;
  }

  const targetId =
    (selectId && tests.some((t) => t.id === selectId) && selectId) ||
    (state.currentId && tests.some((t) => t.id === state.currentId) && state.currentId) ||
    tests[0].id;

  await loadTest(targetId);
}

async function loadTest(id) {
  const data = await apiFetch(`/api/tests/${encodeURIComponent(id)}`);
  state.currentId = id;
  state.data = normalizeTest(data);
  els.testSelect.value = id;
  setDirty(false, "保存済み");
  renderAll();
}

async function saveCurrentTest() {
  if (!state.data) return;
  setStatus("保存中...");
  try {
    if (state.currentId) {
      const saved = await apiFetch(`/api/tests/${encodeURIComponent(state.currentId)}`, {
        method: "PUT",
        body: JSON.stringify(state.data),
      });
      state.data = normalizeTest(saved);
    } else {
      const created = await apiFetch("/api/tests", {
        method: "POST",
        body: JSON.stringify(state.data),
      });
      state.currentId = created.id;
      state.data = normalizeTest(created);
    }
    setDirty(false, "保存しました");
    const { tests } = await apiFetch("/api/tests");
    state.tests = tests;
    renderTestSelector();
  } catch (err) {
    setStatus(`保存エラー: ${err.message}`);
    alert(`保存に失敗しました: ${err.message}`);
  }
}

async function createNewTest() {
  if (state.dirty && !confirm("未保存の変更があります。破棄して新しいテストを作成しますか？")) {
    return;
  }
  const blank = createBlankTest();
  const created = await apiFetch("/api/tests", {
    method: "POST",
    body: JSON.stringify(blank),
  });
  await loadTestList(created.id);
}

async function deleteCurrentTest() {
  if (!state.currentId) return;
  if (!confirm(`「${state.data.title || state.currentId}」を削除しますか？`)) return;
  await apiFetch(`/api/tests/${encodeURIComponent(state.currentId)}`, {
    method: "DELETE",
  });
  state.currentId = null;
  await loadTestList();
}

/* =========================================================
   Data helpers
   ========================================================= */
function todayISO() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function createBlankTest() {
  const today = todayISO();
  return {
    id: `${today}-kanji`,
    title: "かんじテスト",
    grade: "",
    createdAt: today,
    kanjiList: [],
    readingQuestions: [
      { kanji: "", readingType: "訓読み", sentence: "れいぶんの【山】を よむ。", answer: "やま" },
    ],
    writingQuestions: [
      { kanji: "", sentence: "れいぶんの【やま】を かく。", answer: "山", boxCount: 1 },
    ],
  };
}

function normalizeTest(raw) {
  return {
    id: raw.id || `${todayISO()}-kanji`,
    title: raw.title || "かんじテスト",
    grade: raw.grade || "",
    createdAt: raw.createdAt || todayISO(),
    kanjiList: Array.isArray(raw.kanjiList) ? raw.kanjiList : [],
    readingQuestions: Array.isArray(raw.readingQuestions) ? raw.readingQuestions : [],
    writingQuestions: Array.isArray(raw.writingQuestions) ? raw.writingQuestions : [],
  };
}

function parseKanjiList(str) {
  return str
    .split(/[\s,、・/]+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

function setDirty(isDirty, message) {
  state.dirty = isDirty;
  els.saveStatus.textContent = message || (isDirty ? "未保存の変更あり" : "保存済み");
  els.saveStatus.className = `save-status ${isDirty ? "dirty" : "saved"}`;
}

function setStatus(message) {
  els.saveStatus.textContent = message;
  els.saveStatus.className = "save-status";
}

function markDirty() {
  setDirty(true, "未保存の変更あり");
  renderPreview();
}

function formatQuestionNumber(index) {
  return CIRCLED_NUMS[index] || `(${index + 1})`;
}

/* =========================================================
   Rendering: Selector & Editor
   ========================================================= */
function renderTestSelector() {
  els.testSelect.innerHTML = "";
  if (state.tests.length === 0) {
    const opt = document.createElement("option");
    opt.value = "";
    opt.textContent = "（テストなし）";
    els.testSelect.appendChild(opt);
    return;
  }
  for (const t of state.tests) {
    const opt = document.createElement("option");
    opt.value = t.id;
    const datePrefix = t.createdAt ? `${t.createdAt} ` : "";
    opt.textContent = `${datePrefix}${t.title}（読${t.readingCount}/書${t.writingCount}）`;
    if (t.id === state.currentId) opt.selected = true;
    els.testSelect.appendChild(opt);
  }
}

function renderAll() {
  if (!state.data) return;
  els.inputTitle.value = state.data.title;
  els.inputGrade.value = state.data.grade;
  els.inputDate.value = state.data.createdAt;
  els.inputKanjiList.value = state.data.kanjiList.join(" ");

  renderReadingEditor();
  renderWritingEditor();
  renderPreview();
}

function renderReadingEditor() {
  const list = state.data.readingQuestions;
  els.readingList.innerHTML = "";

  if (list.length === 0) {
    els.readingList.innerHTML = `<div class="empty-note">読み問題がありません。「＋ 問題を追加」で追加できます。</div>`;
    return;
  }

  list.forEach((q, idx) => {
    const item = document.createElement("div");
    item.className = "q-item";

    item.innerHTML = `
      <div class="q-item-head">
        <span class="q-badge">読み ${formatQuestionNumber(idx)}</span>
        <div class="q-controls">
          <button type="button" class="icon-btn" data-act="up" title="上へ">↑</button>
          <button type="button" class="icon-btn" data-act="down" title="下へ">↓</button>
          <button type="button" class="icon-btn danger" data-act="del" title="削除">×</button>
        </div>
      </div>
      <div class="q-meta-row">
        <label class="field">
          <span>漢字</span>
          <input type="text" data-field="kanji" value="${escapeAttr(q.kanji || "")}" placeholder="山">
        </label>
        <label class="field">
          <span>区分</span>
          <select data-field="readingType">
            <option value="訓読み" ${q.readingType === "訓読み" ? "selected" : ""}>訓読み</option>
            <option value="音読み" ${q.readingType === "音読み" ? "selected" : ""}>音読み</option>
          </select>
        </label>
        <label class="field">
          <span>読み（メモ・非印刷）</span>
          <input type="text" data-field="answer" value="${escapeAttr(q.answer || "")}" placeholder="やま">
        </label>
      </div>
      <label class="field">
        <span>問題文</span>
        <input type="text" data-field="sentence" value="${escapeAttr(q.sentence || "")}" placeholder="とおくに たかい【山】が みえる。">
      </label>
    `;

    item.querySelectorAll("[data-field]").forEach((input) => {
      input.addEventListener("input", (e) => {
        q[e.target.dataset.field] = e.target.value;
        markDirty();
      });
    });

    item.querySelector('[data-act="up"]').addEventListener("click", () => {
      if (idx === 0) return;
      [list[idx - 1], list[idx]] = [list[idx], list[idx - 1]];
      renderReadingEditor();
      markDirty();
    });

    item.querySelector('[data-act="down"]').addEventListener("click", () => {
      if (idx === list.length - 1) return;
      [list[idx + 1], list[idx]] = [list[idx], list[idx + 1]];
      renderReadingEditor();
      markDirty();
    });

    item.querySelector('[data-act="del"]').addEventListener("click", () => {
      list.splice(idx, 1);
      renderReadingEditor();
      markDirty();
    });

    els.readingList.appendChild(item);
  });
}

function renderWritingEditor() {
  const list = state.data.writingQuestions;
  els.writingList.innerHTML = "";

  if (list.length === 0) {
    els.writingList.innerHTML = `<div class="empty-note">書き取り問題がありません。「＋ 問題を追加」で追加できます。</div>`;
    return;
  }

  list.forEach((q, idx) => {
    const item = document.createElement("div");
    item.className = "q-item";

    item.innerHTML = `
      <div class="q-item-head">
        <span class="q-badge">書き取り ${formatQuestionNumber(idx)}</span>
        <div class="q-controls">
          <button type="button" class="icon-btn" data-act="up" title="上へ">↑</button>
          <button type="button" class="icon-btn" data-act="down" title="下へ">↓</button>
          <button type="button" class="icon-btn danger" data-act="del" title="削除">×</button>
        </div>
      </div>
      <div class="q-meta-row-writing">
        <label class="field">
          <span>漢字</span>
          <input type="text" data-field="kanji" value="${escapeAttr(q.kanji || "")}" placeholder="山">
        </label>
        <label class="field">
          <span>マス数</span>
          <input type="number" min="1" max="6" data-field="boxCount" value="${Number(q.boxCount) || 1}">
        </label>
        <label class="field">
          <span>答え（メモ・非印刷）</span>
          <input type="text" data-field="answer" value="${escapeAttr(q.answer || "")}" placeholder="山">
        </label>
      </div>
      <label class="field">
        <span>問題文</span>
        <input type="text" data-field="sentence" value="${escapeAttr(q.sentence || "")}" placeholder="かぞくで【やま】に のぼった。">
      </label>
    `;

    item.querySelectorAll("[data-field]").forEach((input) => {
      input.addEventListener("input", (e) => {
        const key = e.target.dataset.field;
        if (key === "boxCount") {
          const v = Math.max(1, Math.min(6, parseInt(e.target.value, 10) || 1));
          q.boxCount = v;
        } else {
          q[key] = e.target.value;
        }
        markDirty();
      });
    });

    item.querySelector('[data-act="up"]').addEventListener("click", () => {
      if (idx === 0) return;
      [list[idx - 1], list[idx]] = [list[idx], list[idx - 1]];
      renderWritingEditor();
      markDirty();
    });

    item.querySelector('[data-act="down"]').addEventListener("click", () => {
      if (idx === list.length - 1) return;
      [list[idx + 1], list[idx]] = [list[idx], list[idx + 1]];
      renderWritingEditor();
      markDirty();
    });

    item.querySelector('[data-act="del"]').addEventListener("click", () => {
      list.splice(idx, 1);
      renderWritingEditor();
      markDirty();
    });

    els.writingList.appendChild(item);
  });
}

/* =========================================================
   Rendering: Vertical-Writing School Test Sheet
   ========================================================= */
function escapeHtml(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function escapeAttr(str) {
  return escapeHtml(str).replace(/'/g, "&#39;");
}

/**
 * Render inline furigana notation `{漢字|かんじ}` inside plain text.
 */
function renderInlineRuby(text) {
  const escaped = escapeHtml(text);
  return escaped.replace(
    /\{([^{}|]+)\|([^{}|]+)\}/g,
    '<ruby class="inline-ruby">$1<rt>$2</rt></ruby>'
  );
}

/**
 * Render a reading question sentence:
 * Replaces `【target】` with a sidelined kanji + blank vertical furigana box on the right.
 */
function renderReadingSentence(sentence, answer) {
  const parts = String(sentence || "").split(/(【[^【】]+】)/g);
  return parts
    .map((part) => {
      const m = part.match(/^【([^【】]+)】$/);
      if (!m) return renderInlineRuby(part);
      const targetText = m[1];
      const lenBasis = Math.max(targetText.length * 1.4, (answer || "").length * 1.35, 2.8) + 0.6;
      const boxLen = `${Math.min(9.5, Math.max(3.4, lenBasis)).toFixed(2)}em`;
      return (
        `<ruby class="reading-target">` +
        `<span class="reading-base">${escapeHtml(targetText)}</span>` +
        `<rt class="reading-box-rt"><span class="reading-parens" style="--reading-box-len:${boxLen}"></span></rt>` +
        `</ruby>`
      );
    })
    .join("");
}

/**
 * Render a writing question sentence:
 * Replaces `【prompt】` with crosshair-guided kanji squares + reading prompt on the right.
 */
function renderWritingSentence(sentence, boxCount) {
  const count = Math.max(1, Math.min(6, Number(boxCount) || 1));
  const parts = String(sentence || "").split(/(【[^【】]+】)/g);
  return parts
    .filter((part) => part.length > 0)
    .map((part) => {
      const m = part.match(/^【([^【】]+)】$/);
      if (!m) return `<span class="q-segment">${renderInlineRuby(part)}</span>`;
      const promptText = m[1];
      const boxes = '<span class="kanji-box"></span>'.repeat(count);
      return (
        `<span class="writing-target">` +
        `<span class="kanji-boxes">${boxes}</span>` +
        `<span class="writing-prompt">${escapeHtml(promptText)}</span>` +
        `</span>`
      );
    })
    .join("");
}

function buildHeaderHtml(title, subtitle, grade) {
  const fullTitle = subtitle ? `${title}【${subtitle}】` : title;
  return `
    <header class="sheet-header">
      <div class="sheet-title-wrap">
        <h1 class="sheet-title">${escapeHtml(fullTitle)}</h1>
        ${grade ? `<span class="sheet-grade">${escapeHtml(grade)}</span>` : ""}
      </div>
      <div class="sheet-meta">
        <span class="date-blank"><span class="date-space"></span>月<span class="date-space"></span>日</span>
        <span class="name-box"><span class="name-label">なまえ</span></span>
      </div>
    </header>
  `;
}

function renderPreview() {
  if (!state.data) {
    els.testSheets.innerHTML = `<article class="test-sheet"><div class="sheet-empty">テストを選択してください。</div></article>`;
    return;
  }

  const { title, grade, readingQuestions, writingQuestions } = state.data;
  const baseTitle = title || "かんじテスト";
  const pages = [];

  if (readingQuestions.length > 0) {
    const itemsHtml = readingQuestions
      .map(
        (q, i) => `
          <div class="sheet-question sheet-question-reading">
            <p class="q-text"><span class="q-num">${formatQuestionNumber(i)}</span>${renderReadingSentence(q.sentence, q.answer)}</p>
          </div>
        `
      )
      .join("");

    pages.push(`
      <p class="page-label no-print">1ページ目：よみテスト</p>
      <article class="test-sheet">
        ${buildHeaderHtml(baseTitle, "よみ", grade)}
        <section class="sheet-section">
          <h2 class="section-heading">一、つぎの せんの かんじの よみかたを かきましょう。</h2>
          <div class="section-questions">${itemsHtml}</div>
        </section>
      </article>
    `);
  }

  if (writingQuestions.length > 0) {
    const itemsHtml = writingQuestions
      .map(
        (q, i) => `
          <div class="sheet-question sheet-question-writing">
            <span class="q-num">${formatQuestionNumber(i)}</span>
            <p class="q-text q-text-writing">${renderWritingSentence(q.sentence, q.boxCount)}</p>
          </div>
        `
      )
      .join("");

    const pageNum = pages.length + 1;
    pages.push(`
      <p class="page-label no-print">${pageNum}ページ目：かきとりテスト</p>
      <article class="test-sheet">
        ${buildHeaderHtml(baseTitle, "かき", grade)}
        <section class="sheet-section">
          <h2 class="section-heading">一、つぎの ことばを かんじで かきましょう。</h2>
          <div class="section-questions">${itemsHtml}</div>
        </section>
      </article>
    `);
  }

  if (pages.length === 0) {
    pages.push(`
      <article class="test-sheet">
        ${buildHeaderHtml(baseTitle, "", grade)}
        <div class="sheet-empty">左のパネルから問題を追加してください。</div>
      </article>
    `);
  }

  els.testSheets.innerHTML = pages.join("");
}

function applySheetOptions() {
  const orient = els.optOrientation.value;
  const size = els.optFontsize.value;
  const crosshair = els.optCrosshair.checked;

  els.testSheets.className = [
    "test-sheets",
    `orientation-${orient}`,
    `size-${size}`,
    crosshair ? "show-crosshair" : "",
  ]
    .filter(Boolean)
    .join(" ");

  els.dynamicPageStyle.textContent = `@page { size: A4 ${orient}; margin: 10mm; }`;
}

/* =========================================================
   Event Listeners
   ========================================================= */
els.testSelect.addEventListener("change", async (e) => {
  const nextId = e.target.value;
  if (!nextId) return;
  if (state.dirty && !confirm("未保存の変更があります。破棄して切り替えますか？")) {
    els.testSelect.value = state.currentId || "";
    return;
  }
  await loadTest(nextId);
});

els.btnReload.addEventListener("click", async () => {
  if (state.dirty && !confirm("未保存の変更があります。再読み込みしますか？")) return;
  await loadTestList();
});

els.btnNew.addEventListener("click", createNewTest);
els.btnSave.addEventListener("click", saveCurrentTest);
els.btnDelete.addEventListener("click", deleteCurrentTest);
els.btnPrint.addEventListener("click", () => {
  applySheetOptions();
  window.print();
});

els.inputTitle.addEventListener("input", (e) => {
  state.data.title = e.target.value;
  markDirty();
});
els.inputGrade.addEventListener("input", (e) => {
  state.data.grade = e.target.value;
  markDirty();
});
els.inputDate.addEventListener("input", (e) => {
  state.data.createdAt = e.target.value;
  markDirty();
});
els.inputKanjiList.addEventListener("input", (e) => {
  state.data.kanjiList = parseKanjiList(e.target.value);
  markDirty();
});

els.btnAddReading.addEventListener("click", () => {
  state.data.readingQuestions.push({
    kanji: "",
    readingType: "訓読み",
    sentence: "ここに【漢字】を いれた ぶんを かく。",
    answer: "",
  });
  renderReadingEditor();
  markDirty();
});

els.btnAddWriting.addEventListener("click", () => {
  state.data.writingQuestions.push({
    kanji: "",
    sentence: "ここに【よみ】を いれた ぶんを かく。",
    answer: "",
    boxCount: 1,
  });
  renderWritingEditor();
  markDirty();
});

els.optOrientation.addEventListener("change", applySheetOptions);
els.optFontsize.addEventListener("change", applySheetOptions);
els.optCrosshair.addEventListener("change", applySheetOptions);

// JSON Modal
els.btnJson.addEventListener("click", () => {
  els.jsonError.textContent = "";
  els.jsonTextarea.value = JSON.stringify(state.data, null, 2);
  els.jsonModal.classList.remove("hidden");
});

els.btnJsonClose.addEventListener("click", () => {
  els.jsonModal.classList.add("hidden");
});

els.jsonModal.querySelector(".modal-backdrop").addEventListener("click", () => {
  els.jsonModal.classList.add("hidden");
});

els.btnJsonCopy.addEventListener("click", async () => {
  try {
    await navigator.clipboard.writeText(els.jsonTextarea.value);
    els.btnJsonCopy.textContent = "コピーしました";
    setTimeout(() => (els.btnJsonCopy.textContent = "JSONをコピー"), 1500);
  } catch {
    els.jsonTextarea.select();
    document.execCommand("copy");
  }
});

els.btnJsonApply.addEventListener("click", () => {
  els.jsonError.textContent = "";
  try {
    const parsed = JSON.parse(els.jsonTextarea.value);
    const keepId = state.currentId;
    state.data = normalizeTest({ ...parsed, id: keepId || parsed.id });
    renderAll();
    markDirty();
    els.jsonModal.classList.add("hidden");
  } catch (err) {
    els.jsonError.textContent = `JSONの形式が正しくありません: ${err.message}`;
  }
});

// Keyboard shortcut: Cmd+S / Ctrl+S to save
window.addEventListener("keydown", (e) => {
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "s") {
    e.preventDefault();
    saveCurrentTest();
  }
});

// Init
applySheetOptions();
loadTestList().catch((err) => {
  setStatus(`読み込みエラー: ${err.message}`);
});
