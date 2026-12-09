// ==========================================
// 1. إعدادات الربط
// ==========================================
const GOOGLE_FORM_URL = "https://docs.google.com/forms/d/e/1FAIpQLSeDJjXVPbJdmN2uBk64NVsQTF027U1fd9EKPD4AxAX9l6gpug/viewform?usp=publish-editor";
const SHEET_CSV_URL = "https://docs.google.com/spreadsheets/d/e/2PACX-1vRSkLn7svwWcNSvX53rJBktnD-D_SdQxO6q66dEgOycNw1qrgFjC7Lb2UaOJ_VV7K6bj0wwwfwzmFKa/pub?gid=208395003&single=true&output=csv";

// تفعيل مراجعة الموافقة (true = يعرض Approved فقط | false = يعرض الكل)
const REQUIRE_APPROVAL = true;

// ==========================================
// 2. عناصر الصفحة والمتغيرات العامة
// ==========================================
const videosGrid = document.getElementById("videos-grid");
const statusMessage = document.getElementById("status-message");
const searchInput = document.getElementById("search-input");
const filterButtons = document.querySelectorAll(".filter-btn");
const uploadFormBtn = document.getElementById("upload-form-btn");

uploadFormBtn.href = GOOGLE_FORM_URL;

let allVideos = [];
let currentCategory = "all";

// ==========================================
// 3. تحويل روابط Google Drive و YouTube إلى Embed
// ==========================================
function getEmbedUrl(rawUrl) {
  if (!rawUrl) return null;
  const url = rawUrl.trim();

  // Google Drive: drive.google.com/file/d/FILE_ID/(view|preview|edit)
  const driveMatch = url.match(/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)(?:\/(?:view|preview|edit))?/);
  if (driveMatch && driveMatch[1]) {
    return `https://drive.google.com/file/d/${driveMatch[1]}/preview`;
  }

  // Google Drive: drive.google.com/open?id=FILE_ID أو uc?id=FILE_ID
  const driveIdMatch = url.match(/drive\.google\.com\/(?:open|uc)\?.*?id=([a-zA-Z0-9_-]+)/);
  if (driveIdMatch && driveIdMatch[1]) {
    return `https://drive.google.com/file/d/${driveIdMatch[1]}/preview`;
  }

  // YouTube
  const ytMatch = url.match(/(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/)|youtu\.be\/)([a-zA-Z0-9_-]{11})/);
  if (ytMatch && ytMatch[1]) {
    return `https://www.youtube.com/embed/${ytMatch[1]}`;
  }

  return null;
}

// ==========================================
// 4. قراءة وتحليل ملف CSV
// ==========================================
function parseCSV(csvText) {
  const rows = [];
  let currentRow = [];
  let currentVal = "";
  let insideQuotes = false;

  for (let i = 0; i < csvText.length; i++) {
    const char = csvText[i];
    const nextChar = csvText[i + 1];

    if (char === '"') {
      if (insideQuotes && nextChar === '"') {
        currentVal += '"';
        i++;
      } else {
        insideQuotes = !insideQuotes;
      }
    } else if (char === "," && !insideQuotes) {
      currentRow.push(currentVal.trim());
      currentVal = "";
    } else if ((char === "\n" || (char === "\r" && nextChar === "\n")) && !insideQuotes) {
      if (char === "\r") i++;
      currentRow.push(currentVal.trim());
      if (currentRow.some(cell => cell !== "")) {
        rows.push(currentRow);
      }
      currentRow = [];
      currentVal = "";
    } else {
      currentVal += char;
    }
  }

  if (currentVal !== "" || currentRow.length > 0) {
    currentRow.push(currentVal.trim());
    rows.push(currentRow);
  }

  return rows;
}

// ==========================================
// 5. جلب البيانات من Google Sheet
// ==========================================
async function fetchVideos() {
  try {
    const cacheBusterUrl = `${SHEET_CSV_URL}&t=${Date.now()}`;
    const response = await fetch(cacheBusterUrl);
    if (!response.ok) throw new Error("فشل الاتصال بملف البيانات");

    const csvText = await response.text();
    const rows = parseCSV(csvText);

    if (rows.length <= 1) {
      statusMessage.textContent = "لا توجد فيديوهات منشورة حالياً. كن أول من يشارك مهارته!";
      return;
    }

    // [0] Timestamp | [1] Email | [2] Name | [3] Title | [4] Category | [5] Duration | [6] Link | [7] Description | [8] Agreement | [9] Status
    const dataRows = rows.slice(1);

    allVideos = dataRows
      .map(cols => {
        const author = cols[2] || "مستخدم";
        const title = cols[3] || "بدون عنوان";
        const category = cols[4] || "أخرى";
        const duration = cols[5] || "أقل من ساعة";
        const rawUrl = cols[6] || "";
        const description = cols[7] || "";
        const status = (cols[9] || "").toLowerCase();

        return {
          author,
          title,
          category,
          duration,
          embedUrl: getEmbedUrl(rawUrl),
          description,
          status
        };
      })
      .filter(video => {
        if (!video.embedUrl) return false;
        if (REQUIRE_APPROVAL) {
          return video.status === "approved";
        }
        return true;
      })
      .reverse();

    renderVideos();
  } catch (error) {
    console.error(error);
    statusMessage.textContent = "حدث خطأ أثناء تحميل الفيديوهات. تأكد من نشر الشيت بصيغة CSV.";
  }
}

// ==========================================
// 6. عرض الفيديوهات وتطبيق البحث والفلتر
// ==========================================
function renderVideos() {
  const searchTerm = searchInput.value.trim().toLowerCase();

  const filtered = allVideos.filter(video => {
    const matchesCategory =
      currentCategory === "all" ||
      video.category.toLowerCase() === currentCategory.toLowerCase();

    const matchesSearch =
      video.title.toLowerCase().includes(searchTerm) ||
      video.description.toLowerCase().includes(searchTerm) ||
      video.author.toLowerCase().includes(searchTerm) ||
      video.category.toLowerCase().includes(searchTerm);

    return matchesCategory && matchesSearch;
  });

  videosGrid.innerHTML = "";

  if (filtered.length === 0) {
    statusMessage.style.display = "block";
    statusMessage.textContent = "لا توجد فيديوهات مطابقة لبحثك حالياً.";
    return;
  }

  statusMessage.style.display = "none";

  filtered.forEach(video => {
    const card = document.createElement("article");
    card.className = "video-card";

    card.innerHTML = `
      <div class="video-wrapper">
        <iframe 
          src="${video.embedUrl}" 
          allow="autoplay; fullscreen" 
          allowfullscreen 
          loading="lazy">
        </iframe>
      </div>
      <div class="card-body">
        <div class="card-meta">
          <span class="badge">${escapeHTML(video.category)}</span>
          <span class="duration">⏱ ${escapeHTML(video.duration)}</span>
        </div>
        <h2 class="card-title">${escapeHTML(video.title)}</h2>
        <div class="card-author">بواسطة: ${escapeHTML(video.author)}</div>
        <p class="card-desc">${escapeHTML(video.description)}</p>
      </div>
    `;

    videosGrid.appendChild(card);
  });
}

function escapeHTML(str) {
  const div = document.createElement("div");
  div.textContent = str;
  return div.innerHTML;
}

searchInput.addEventListener("input", renderVideos);

filterButtons.forEach(btn => {
  btn.addEventListener("click", () => {
    filterButtons.forEach(b => b.classList.remove("active"));
    btn.classList.add("active");
    currentCategory = btn.dataset.category;
    renderVideos();
  });
});

fetchVideos();