// ==========================================
// إعدادات المشروع - "ساعة من وقتك"
// ==========================================
const CSV_URL =
  "https://docs.google.com/spreadsheets/d/e/2PACX-1vR_REPLACE_WITH_YOUR_PUBLISHED_CSV_ID/pub?output=csv";

const REQUIRE_APPROVAL = true;
const APPROVED_VALUE = "approved";

// عناصر الصفحة
const videosGrid = document.getElementById("videosGrid");
const searchInput = document.getElementById("searchInput");
const categoryButtons = document.querySelectorAll(".category-btn");
const emptyState = document.getElementById("emptyState");
const totalVideosCount = document.getElementById("totalVideosCount");

let allVideos = [];
let activeCategory = "all";
let searchQuery = "";

// ==========================================
// تحليل CSV بدقة (يدعم الفواصل والاقتباسات)
// ==========================================
function parseCSV(csvText) {
  const rows = [];
  let currentRow = [];
  let currentValue = "";
  let insideQuotes = false;

  for (let i = 0; i < csvText.length; i++) {
    const char = csvText[i];
    const nextChar = csvText[i + 1];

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
    } else if ((char === "\n" || char === "\r") && !insideQuotes) {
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
// تحويل روابط YouTube و Google Drive إلى Embed
// ==========================================
function getEmbedUrl(rawUrl) {
  if (!rawUrl) return null;
  const url = rawUrl.trim();

  // Google Drive: https://drive.google.com/file/d/FILE_ID/view?...
  const driveFileMatch = url.match(/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)/);
  if (driveFileMatch && driveFileMatch[1]) {
    return `https://drive.google.com/file/d/${driveFileMatch[1]}/preview`;
  }

  // Google Drive: https://drive.google.com/open?id=FILE_ID
  const driveOpenMatch = url.match(/[?&]id=([a-zA-Z0-9_-]+)/);
  if (url.includes("drive.google.com") && driveOpenMatch && driveOpenMatch[1]) {
    return `https://drive.google.com/file/d/${driveOpenMatch[1]}/preview`;
  }

  // YouTube: watch?v=ID أو youtu.be/ID أو shorts/ID أو embed/ID
  const ytMatch = url.match(
    /(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/)|youtu\.be\/)([a-zA-Z0-9_-]{11})/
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
// فتح الفيديو في وضع ملء الشاشة (Fullscreen)
// ==========================================
async function openVideoFullscreen(wrapperEl, embedUrl, title) {
  const iframe = wrapperEl.querySelector("iframe");
  if (!iframe) return;

  try {
    if (wrapperEl.requestFullscreen) {
      await wrapperEl.requestFullscreen();
      return;
    }
    if (wrapperEl.webkitRequestFullscreen) {
      wrapperEl.webkitRequestFullscreen();
      return;
    }
    if (iframe.requestFullscreen) {
      await iframe.requestFullscreen();
      return;
    }
  } catch (err) {
    // في حال منع المتصفح Fullscreen على iframe خارجي، نستخدم نافذة عرض كبيرة كبديل
  }

  openFallbackTheaterModal(embedUrl, title);
}

function openFallbackTheaterModal(embedUrl, title) {
  // إزالة نافذة قديمة إن وُجدت
  const existing = document.getElementById("videoTheaterModal");
  if (existing) existing.remove();

  const modal = document.createElement("div");
  modal.id = "videoTheaterModal";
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
    <div style="width: 100%; max-width: 1100px; display: flex; justify-content: space-between; align-items: center; color: #fff;">
      <span style="font-weight: 700; font-size: 1rem;">${escapeHTML(title || "عرض الفيديو")}</span>
      <button id="closeTheaterBtn" type="button" style="
        background: #e11d48;
        color: #fff;
        border: none;
        border-radius: 8px;
        padding: 8px 14px;
        cursor: pointer;
        font-weight: 600;
      ">إغلاق ✕</button>
    </div>
    <div style="width: 100%; max-width: 1100px; aspect-ratio: 16 / 9; background: #000; border-radius: 12px; overflow: hidden;">
      <iframe
        src="${escapeHTML(embedUrl)}"
        style="width: 100%; height: 100%; border: 0;"
        allow="autoplay; fullscreen; picture-in-picture"
        allowfullscreen
      ></iframe>
    </div>
  `;

  document.body.appendChild(modal);

  const closeModal = () => modal.remove();
  modal.querySelector("#closeTheaterBtn").addEventListener("click", closeModal);
  modal.addEventListener("click", (e) => {
    if (e.target === modal) closeModal();
  });
}

// ==========================================
// تحميل البيانات من Google Sheets CSV
// ==========================================
async function loadVideos() {
  try {
    // إضافة timestamp لتقليل الكاش قدر الإمكان
    const bustUrl = `${CSV_URL}${CSV_URL.includes("?") ? "&" : "?"}_t=${Date.now()}`;
    const response = await fetch(bustUrl, { cache: "no-store" });
    if (!response.ok) {
      throw new Error("فشل تحميل بيانات الجدول");
    }

    const csvText = await response.text();
    const rows = parseCSV(csvText);

    if (rows.length <= 1) {
      allVideos = [];
      renderVideos();
      return;
    }

    // تخطي صف العناوين (الصف الأول)
    const dataRows = rows.slice(1);

    allVideos = dataRows
      .map((row, index) => {
        // ترتيب الأعمدة المتوقع في الشيت:
        // A(0): Timestamp, B(1): Email, C(2): Creator Name, D(3): Title,
        // E(4): Category, F(5): Duration, G(6): Video Link, H(7): Description,
        // I(8): Confirmation, J(9): Status
        const creator = row[2] || "مشارك";
        const title = row[3] || "بدون عنوان";
        const category = row[4] || "أخرى";
        const duration = row[5] || "";
        const rawLink = row[6] || "";
        const description = row[7] || "";
        const status = (row[9] || "").trim().toLowerCase();

        const embedUrl = getEmbedUrl(rawLink);
        if (!embedUrl) return null;

        if (REQUIRE_APPROVAL && status !== APPROVED_VALUE) {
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
          description,
        };
      })
      .filter(Boolean);

    renderVideos();
  } catch (error) {
    console.error("Error loading videos:", error);
    if (videosGrid) {
      videosGrid.innerHTML = `
        <p style="grid-column: 1 / -1; text-align: center; padding: 24px;">
          تعذر تحميل الفيديوهات حالياً، حاول تحديث الصفحة بعد قليل.
        </p>
      `;
    }
  }
}

// ==========================================
// فلترة وعرض الكروت
// ==========================================
function renderVideos() {
  if (!videosGrid) return;

  const filtered = allVideos.filter((video) => {
    const matchesCategory =
      activeCategory === "all" ||
      video.category.trim().toLowerCase() === activeCategory.trim().toLowerCase();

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
    totalVideosCount.textContent = filtered.length;
  }

  videosGrid.innerHTML = "";

  if (filtered.length === 0) {
    if (emptyState) emptyState.style.display = "block";
    return;
  }

  if (emptyState) emptyState.style.display = "none";

  filtered.forEach((video) => {
    const card = document.createElement("article");
    card.className = "video-card";

    card.innerHTML = `
      <div class="video-wrapper" data-embed="${escapeHTML(video.embedUrl)}" data-title="${escapeHTML(video.title)}">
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
          <span class="badge category-badge">${escapeHTML(video.category)}</span>
          ${video.duration ? `<span class="badge duration-badge">${escapeHTML(video.duration)}</span>` : ""}
        </div>
        <h3 class="video-title">${escapeHTML(video.title)}</h3>
        <p class="video-creator">بواسطة: ${escapeHTML(video.creator)}</p>
        ${video.description ? `<p class="video-description">${escapeHTML(video.description)}</p>` : ""}
        <div class="video-actions" style="margin-top: 10px; display: flex; gap: 8px; flex-wrap: wrap;">
          <button type="button" class="fullscreen-btn" style="
            padding: 6px 12px;
            border-radius: 8px;
            border: 1px solid currentColor;
            background: transparent;
            cursor: pointer;
            font-size: 0.85rem;
            font-weight: 600;
          ">⛶ ملء الشاشة</button>
        </div>
      </div>
    `;

    const wrapperEl = card.querySelector(".video-wrapper");
    const fsBtn = card.querySelector(".fullscreen-btn");
    fsBtn.addEventListener("click", () => {
      openVideoFullscreen(wrapperEl, video.embedUrl, video.title);
    });

    videosGrid.appendChild(card);
  });
}

// ==========================================
// أحداث البحث والفلاتر
// ==========================================
if (searchInput) {
  searchInput.addEventListener("input", (e) => {
    searchQuery = e.target.value;
    renderVideos();
  });
}

categoryButtons.forEach((btn) => {
  btn.addEventListener("click", () => {
    categoryButtons.forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    activeCategory = btn.dataset.category || "all";
    renderVideos();
  });
});

// بدء التحميل عند فتح الصفحة
document.addEventListener("DOMContentLoaded", loadVideos);
