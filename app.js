
// ==========================================
// إعدادات المشروع - "ساعة من وقتك"
// ==========================================

const SHEET_ID = "1OKM9yWd8YDG3Vbwpxrv9mKGpHcvbgpUudjRZRJ6BPe0";
const SHEET_NAME = "ردود النموذج 1";

// رابط تصدير CSV المباشر من Google Sheets
const CSV_URL = `https://docs.google.com/spreadsheets/d/${SHEET_ID}/gviz/tq?tqx=out:csv&sheet=${encodeURIComponent(
  SHEET_NAME
)}`;

// تم تعطيل الموافقة اليدوية
const REQUIRE_APPROVAL = false;
const APPROVED_VALUE = "approved";

// ==========================================
// عناصر الصفحة
// ==========================================

const videosGrid =
  document.getElementById("videos-grid") ||
  document.getElementById("videosGrid");

const searchInput =
  document.getElementById("search-input") ||
  document.getElementById("searchInput");

const categoryButtons = Array.from(
  document.querySelectorAll(".filter-btn, .category-btn")
);

const statusMessage =
  document.getElementById("status-message") ||
  document.getElementById("emptyState");

const totalVideosCount =
  document.getElementById("totalVideosCount");

let allVideos = [];
let activeCategory = "all";
let searchQuery = "";


// ==========================================
// إظهار رسائل الحالة
// ==========================================

function setStatus(message, isError = false) {
  if (!statusMessage) return;

  statusMessage.style.display = "block";
  statusMessage.textContent = message;
  statusMessage.dataset.state = isError ? "error" : "info";
}

function hideStatus() {
  if (!statusMessage) return;

  statusMessage.style.display = "none";
  statusMessage.textContent = "";
}


// ==========================================
// تحليل CSV
// ==========================================

function parseCSV(csvText) {
  if (typeof csvText !== "string" || !csvText.trim()) {
    return [];
  }

  const rows = [];
  let currentRow = [];
  let currentValue = "";
  let insideQuotes = false;

  const text =
    csvText.charCodeAt(0) === 0xfeff
      ? csvText.slice(1)
      : csvText;

  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    const nextChar = text[i + 1];

    if (char === '"') {
      if (insideQuotes && nextChar === '"') {
        currentValue += '"';
        i++;
      } else {
        insideQuotes = !insideQuotes;
      }
    } else if (char === "," && !insideQuotes) {
      currentRow.push(currentValue.trim());
      currentValue = "";
    } else if (
      (char === "\n" || char === "\r") &&
      !insideQuotes
    ) {
      if (char === "\r" && nextChar === "\n") {
        i++;
      }

      currentRow.push(currentValue.trim());

      if (currentRow.some((cell) => cell !== "")) {
        rows.push(currentRow);
      }

      currentRow = [];
      currentValue = "";
    } else {
      currentValue += char;
    }
  }

  if (currentValue.length > 0 || currentRow.length > 0) {
    currentRow.push(currentValue.trim());

    if (currentRow.some((cell) => cell !== "")) {
      rows.push(currentRow);
    }
  }

  return rows;
}


// ==========================================
// تحويل روابط YouTube و Google Drive
// إلى روابط Embed
// ==========================================

function getEmbedUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== "string") {
    return null;
  }

  const url = rawUrl.trim();

  if (!url) return null;

  // Google Drive: /file/d/FILE_ID/view أو preview

  const driveFileMatch = url.match(
    /drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)/
  );

  if (driveFileMatch && driveFileMatch[1]) {
    return `https://drive.google.com/file/d/${driveFileMatch[1]}/preview`;
  }

  // Google Drive: open?id=FILE_ID أو uc?id=FILE_ID

  if (url.includes("drive.google.com")) {
    const driveIdMatch = url.match(
      /[?&]id=([a-zA-Z0-9_-]+)/
    );

    if (driveIdMatch && driveIdMatch[1]) {
      return `https://drive.google.com/file/d/${driveIdMatch[1]}/preview`;
    }
  }

  // YouTube: watch?v=ID أو youtu.be أو shorts أو embed أو live

  const ytMatch = url.match(
    /(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/|live\/)|youtu\.be\/)([a-zA-Z0-9_-]{11})/
  );

  if (ytMatch && ytMatch[1]) {
    return `https://www.youtube.com/embed/${ytMatch[1]}`;
  }

  return null;
}


// ==========================================
// تأمين النصوص ضد XSS
// ==========================================

function escapeHTML(str = "") {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}


// ==========================================
// فتح الفيديو في وضع ملء الشاشة
// ==========================================

async function openVideoFullscreen(wrapperEl, embedUrl, title) {
  const iframe = wrapperEl
    ? wrapperEl.querySelector("iframe")
    : null;

  try {
    if (
      wrapperEl &&
      typeof wrapperEl.requestFullscreen === "function"
    ) {
      await wrapperEl.requestFullscreen();
      return;
    }

    if (
      wrapperEl &&
      typeof wrapperEl.webkitRequestFullscreen === "function"
    ) {
      wrapperEl.webkitRequestFullscreen();
      return;
    }

    if (
      iframe &&
      typeof iframe.requestFullscreen === "function"
    ) {
      await iframe.requestFullscreen();
      return;
    }

    if (
      iframe &&
      typeof iframe.webkitRequestFullscreen === "function"
    ) {
      iframe.webkitRequestFullscreen();
      return;
    }
  } catch (_err) {
    // في حال منع المتصفح Fullscreen المباشر
    // نفتح نافذة العرض الكبيرة
  }

  openFallbackTheaterModal(embedUrl, title);
}


// ==========================================
// نافذة عرض الفيديو البديلة
// ==========================================

function openFallbackTheaterModal(embedUrl, title) {
  const existing = document.getElementById("videoTheaterModal");

  if (existing) existing.remove();

  const modal = document.createElement("div");

  modal.id = "videoTheaterModal";
  modal.setAttribute("role", "dialog");
  modal.setAttribute("aria-modal", "true");

  modal.style.cssText = `
    position: fixed;
    inset: 0;
    background: rgba(0, 0, 0, 0.92);
    z-index: 9999;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    padding: 16px;
    gap: 12px;
  `;

  modal.innerHTML = `
    <div style="
      width: 100%;
      max-width: 1100px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      color: #fff;
      gap: 12px;
    ">
      <span style="
        font-weight: 700;
        font-size: 1rem;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      ">
        ${escapeHTML(title || "عرض الفيديو")}
      </span>

      <button
        id="closeTheaterBtn"
        type="button"
        style="
          background: #e11d48;
          color: #fff;
          border: none;
          border-radius: 8px;
          padding: 8px 14px;
          cursor: pointer;
          font-weight: 600;
          flex-shrink: 0;
        "
      >
        إغلاق ✕
      </button>
    </div>

    <div style="
      width: 100%;
      max-width: 1100px;
      aspect-ratio: 16 / 9;
      background: #000;
      border-radius: 12px;
      overflow: hidden;
    ">
      <iframe
        src="${escapeHTML(embedUrl)}"
        title="${escapeHTML(title || "عرض الفيديو")}"
        style="width: 100%; height: 100%; border: 0;"
        allow="autoplay; fullscreen; picture-in-picture"
        allowfullscreen
      ></iframe>
    </div>
  `;

  document.body.appendChild(modal);

  const closeModal = () => {
    document.removeEventListener("keydown", onKeyDown);
    modal.remove();
  };

  const onKeyDown = (e) => {
    if (e.key === "Escape") {
      closeModal();
    }
  };

  modal
    .querySelector("#closeTheaterBtn")
    .addEventListener("click", closeModal);

  modal.addEventListener("click", (e) => {
    if (e.target === modal) {
      closeModal();
    }
  });

  document.addEventListener("keydown", onKeyDown);
}


// ==========================================
// تحديد فهارس الأعمدة بشكل صحيح
// ==========================================

function resolveColumnIndices(headerRow = []) {
  const normalizedHeaders = headerRow.map((header) =>
    String(header || "")
      .trim()
      .toLowerCase()
      .replace(/\s+/g, " ")
  );

  // البحث عن اسم العمود بالكامل
  // بدل البحث عن كلمة جزئية قد تتكرر في عمود آخر

  const findExact = (keywords, fallback) => {
    const index = normalizedHeaders.findIndex((header) =>
      keywords.some((keyword) => header === keyword)
    );

    return index !== -1 ? index : fallback;
  };

  return {
    creator: findExact(
      [
        "your name or nickname",
        "name",
        "creator",
        "الاسم"
      ],
      2
    ),

    title: findExact(
      [
        "skill / video title",
        "skill/video title",
        "title",
        "عنوان"
      ],
      3
    ),

    category: findExact(
      [
        "category",
        "تصنيف"
      ],
      4
    ),

    duration: findExact(
      [
        "video duration",
        "duration",
        "المدة"
      ],
      5
    ),

    link: findExact(
      [
        "video link (google drive)",
        "video link",
        "link",
        "url"
      ],
      6
    ),

    description: findExact(
      [
        "short skill description",
        "description",
        "وصف"
      ],
      7
    ),

    status: findExact(
      [
        "status",
        "الحالة"
      ],
      9
    )
  };
}


// ==========================================
// تحميل البيانات من Google Sheets CSV
// ==========================================

async function loadVideos() {
  if (!videosGrid) return;

  setStatus("جاري تحميل الفيديوهات...");

  try {
    const sep = CSV_URL.includes("?") ? "&" : "?";

    const bustUrl = `${CSV_URL}${sep}_t=${Date.now()}`;

    const response = await fetch(bustUrl, {
      cache: "no-store",
      redirect: "follow"
    });

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }

    const csvText = await response.text();

    if (
      csvText.trim().startsWith("<!DOCTYPE html") ||
      csvText.trim().startsWith("<html")
    ) {
      throw new Error("Sheet is not publicly readable");
    }

    const rows = parseCSV(csvText);

    if (rows.length <= 1) {
      allVideos = [];
      renderVideos();
      return;
    }

    const cols = resolveColumnIndices(rows[0]);

    const dataRows = rows.slice(1);

    allVideos = dataRows
      .map((row, index) => {
        const creator =
          (row[cols.creator] || "").trim() || "مشارك";

        const title =
          (row[cols.title] || "").trim() || "بدون عنوان";

        const category =
          (row[cols.category] || "").trim() || "أخرى";

        const duration =
          (row[cols.duration] || "").trim();

        const rawLink =
          (row[cols.link] || "").trim();

        const description =
          (row[cols.description] || "").trim();

        const status =
          (row[cols.status] || "").trim().toLowerCase();

        // تحويل الرابط إلى Embed
        const embedUrl = getEmbedUrl(rawLink);

        // استبعاد الصفوف التي لا تحتوي على رابط مدعوم
        if (!embedUrl) return null;

        // التحقق من الموافقة عند تفعيلها
        if (
          REQUIRE_APPROVAL &&
          status !== APPROVED_VALUE
        ) {
          return null;
        }

        return {
          id: index,
          creator,
          title,
          category,
          duration,
          rawLink,
          embedUrl,
          description
        };
      })
      .filter(Boolean);

    console.log("Videos loaded successfully:", allVideos.length);

    renderVideos();

  } catch (error) {
    console.error("Error loading videos:", error);

    allVideos = [];

    videosGrid.innerHTML = "";

    if (totalVideosCount) {
      totalVideosCount.textContent = "0";
    }

    setStatus(
      "تعذر تحميل الفيديوهات. تأكد أن صلاحية الوصول العام للشيت مضبوطة على (أي شخص لديه الرابط يمكنه العرض).",
      true
    );
  }
}


// ==========================================
// فلترة وعرض الفيديوهات
// ==========================================

function renderVideos() {
  if (!videosGrid) return;

  const filtered = allVideos.filter((video) => {
    const matchesCategory =
      activeCategory === "all" ||
      video.category.trim().toLowerCase() ===
        activeCategory.trim().toLowerCase();

    const q = searchQuery.trim().toLowerCase();

    const matchesSearch =
      !q ||
      video.title.toLowerCase().includes(q) ||
      video.creator.toLowerCase().includes(q) ||
      video.category.toLowerCase().includes(q) ||
      video.description.toLowerCase().includes(q);

    return matchesCategory && matchesSearch;
  });

  if (totalVideosCount) {
    totalVideosCount.textContent = String(filtered.length);
  }

  videosGrid.innerHTML = "";

  if (filtered.length === 0) {
    setStatus("لا توجد فيديوهات للعرض حالياً.");
    return;
  }

  hideStatus();

  const fragment = document.createDocumentFragment();

  filtered.forEach((video) => {
    const card = document.createElement("article");

    card.className = "video-card";

    card.innerHTML = `
      <div
        class="video-wrapper"
        data-embed="${escapeHTML(video.embedUrl)}"
        data-title="${escapeHTML(video.title)}"
      >
        <iframe
          src="${escapeHTML(video.embedUrl)}"
          title="${escapeHTML(video.title)}"
          allow="autoplay; fullscreen; picture-in-picture"
          allowfullscreen
          loading="lazy"
        ></iframe>
      </div>

      <div class="video-content">

        <div class="video-meta">
          <span class="badge category-badge">
            ${escapeHTML(video.category)}
          </span>

          ${
            video.duration
              ? `
                <span class="badge duration-badge">
                  ${escapeHTML(video.duration)}
                </span>
              `
              : ""
          }
        </div>

        <h3 class="video-title">
          ${escapeHTML(video.title)}
        </h3>

        <p class="video-creator">
          بواسطة: ${escapeHTML(video.creator)}
        </p>

        ${
          video.description
            ? `
              <p class="video-description">
                ${escapeHTML(video.description)}
              </p>
            `
            : ""
        }

        <div
          class="video-actions"
          style="
            margin-top: 10px;
            display: flex;
            gap: 8px;
            flex-wrap: wrap;
          "
        >
          <button
            type="button"
            class="fullscreen-btn"
            style="
              padding: 6px 12px;
              border-radius: 8px;
              border: 1px solid currentColor;
              background: transparent;
              cursor: pointer;
              font-size: 0.85rem;
              font-weight: 600;
            "
          >
            ⛶ ملء الشاشة
          </button>
        </div>

      </div>
    `;

    const wrapperEl = card.querySelector(".video-wrapper");

    const fsBtn = card.querySelector(".fullscreen-btn");

    if (fsBtn) {
      fsBtn.addEventListener("click", () => {
        openVideoFullscreen(
          wrapperEl,
          video.embedUrl,
          video.title
        );
      });
    }

    fragment.appendChild(card);
  });

  videosGrid.appendChild(fragment);
}


// ==========================================
// أحداث البحث والفلاتر
// ==========================================

if (searchInput) {
  searchInput.addEventListener("input", (e) => {
    searchQuery = e.target.value || "";
    renderVideos();
  });
}

categoryButtons.forEach((btn) => {
  btn.addEventListener("click", () => {
    categoryButtons.forEach((b) =>
      b.classList.remove("active")
    );

    btn.classList.add("active");

    activeCategory = (
      btn.dataset.category || "all"
    ).trim();

    renderVideos();
  });
});


// ==========================================
// بدء التحميل عند فتح الصفحة
// ==========================================

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", loadVideos);
} else {
  loadVideos();
}
