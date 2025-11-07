const fs = require("fs");
const path = require("path");

// storage 
const dataFile = path.join(__dirname, "..", "data", "readinglist.json");
if (!fs.existsSync(dataFile)) fs.writeFileSync(dataFile, "[]");

let listCache = null;
function loadReadingList() {
  try {
    if (!listCache) {
      listCache = JSON.parse(fs.readFileSync(dataFile, "utf8") || "[]");
    }
    return listCache;
  } catch (e) {
    console.warn("[author] read fail", e);
    return [];
  }
}
function saveReadingList(list) {
  try {
    listCache = list;
    fs.writeFileSync(dataFile, JSON.stringify(list, null, 2));
  } catch (e) {
    console.warn("[author] write fail", e);
  }
}
// check if book already in list (by title+author)
function isBookInList(title, author) {
  const list = loadReadingList();
  return list.some(b => (b.title || "").trim() === (title || "").trim()
                     && (b.author || "").trim() === (author || "").trim());
}

const params = new URLSearchParams(window.location.search);
const authorKey = params.get("key"); // e.g. /authors/OL23919A
const authorName = params.get("name") || "Selected Author";

const titleEl    = document.getElementById("authorTitle");
const subEl      = document.getElementById("authorSub");
const bookList   = document.getElementById("bookList");
const bookStatus = document.getElementById("bookStatus");
const detailBody = document.getElementById("detailBody");

titleEl.textContent = authorName;
subEl.textContent   = `Showing books for ${authorName}.`;

if (!authorKey) {
  bookStatus.textContent = "Author key is missing.";
} else {
  fetchBooks(authorKey);
}

// fetch works
async function fetchBooks(key) {
  bookStatus.textContent = "Loading books...";
  try {
    const cleanKey = key.replace("/authors/", "");
    const res  = await fetch(`https://openlibrary.org/authors/${cleanKey}/works.json`);
    const data = await res.json();

    if (!data?.entries?.length) {
      bookStatus.textContent = "No books found for this author.";
      return;
    }

    bookList.innerHTML = "";
    const works = data.entries.slice(0, 15); // top 15

    works.forEach((bk) => {
      const title   = bk.title || "Untitled";
      const year    = bk.first_publish_date || bk.first_publish_year || "N/A";
      const workKey = bk.key; // /works/OLxxxxW
      const coverId = Array.isArray(bk.covers) && bk.covers.length ? bk.covers[0] : null;

      const addedAlready = isBookInList(title, authorName);

      const card = document.createElement("div");
      card.className = "book-card";
      card.setAttribute("data-work", workKey);
      card.setAttribute("data-title", title);
      card.setAttribute("data-year", year);

      // placeholder cover; kita isi async
      card.innerHTML = `
        <div class="book-cover"><span style="opacity:.6">No cover</span></div>
        <div class="book-body">
          <div class="book-title">${title}</div>
          <div class="book-meta">Author: ${authorName}</div>
          <div class="book-meta">Published: ${year}</div>
          <div class="book-actions">
            <button class="small-btn add-btn" ${addedAlready ? "disabled style='opacity:.6;cursor:not-allowed;'" : ""}>
              ${addedAlready ? "Added ✓" : "Add"}
            </button>
            <button class="small-btn view-btn">View</button>
          </div>
        </div>
      `;
      bookList.appendChild(card);

      //  try to load a cover 
      const coverEl = card.querySelector(".book-cover");
      loadCover(coverEl, workKey, coverId, title);
    });

    bookStatus.textContent = `Showing ${Math.min(15, data.entries.length)} of ${data.entries.length} works. Click "View" to see full details.`;

    // ADD
    bookList.querySelectorAll(".add-btn").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        const parent = btn.closest(".book-card");
        const book = {
          title:  parent.getAttribute("data-title"),
          author: authorName,
          year:   parent.getAttribute("data-year"),
        };
        addToReadingList(book);

        // update UI to "Added ✓"
        btn.textContent = "Added ✓";
        btn.disabled = true;
        btn.style.opacity = "0.6";
        btn.style.cursor = "not-allowed";
      });
    });

    // VIEW
    bookList.querySelectorAll(".view-btn").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        const parent = btn.closest(".book-card");
        showBookDetail(parent.getAttribute("data-work"),
                       parent.getAttribute("data-title"));
      });
    });

    // click whole card to view
    bookList.querySelectorAll(".book-card").forEach((card) => {
      card.addEventListener("click", () => {
        showBookDetail(card.getAttribute("data-work"),
                       card.getAttribute("data-title"));
      });
    });

  } catch (err) {
    console.error(err);
    bookStatus.textContent = "Error fetching books.";
  }
}

// cover fallback 
async function loadCover(coverEl, workKey, coverId, title) {
  // 1) cover id 
  if (coverId) {
    coverEl.innerHTML = `<img src="https://covers.openlibrary.org/b/id/${coverId}-M.jpg" alt="${title}">`;
    return;
  }
  try {
    // 2)  /works/{id}.json
    const w = await fetch(`https://openlibrary.org${workKey}.json`).then(r => r.json());
    const wCover = Array.isArray(w.covers) && w.covers.length ? w.covers[0] : null;
    if (wCover) {
      coverEl.innerHTML = `<img src="https://covers.openlibrary.org/b/id/${wCover}-M.jpg" alt="${title}">`;
      return;
    }
    // 3) fallback: first edition cover
    const ed = await fetch(`https://openlibrary.org${workKey}/editions.json?limit=1`).then(r => r.json());
    const first = ed?.entries?.[0];
    const eCover = (first?.covers && first.covers[0]) || first?.cover_i || null;
    if (eCover) {
      coverEl.innerHTML = `<img src="https://covers.openlibrary.org/b/id/${eCover}-M.jpg" alt="${title}">`;
      return;
    }
  } catch (e) {
    console.warn("cover fallback failed", e);
  }
}

// add to list 
function addToReadingList(book) {
  const list = loadReadingList();
  list.push({
    id: Date.now(),
    title: book.title,
    author: book.author,
    year: book.year,
    status: "Not started",
    summary: "",
  });
  saveReadingList(list);
  showPopup(`✅ "${book.title}" added to Reading List!`);
}

// view details (with better edition & synopsis)
async function showBookDetail(workKey, fallbackTitle = "Selected Book") {
  if (!workKey) {
    detailBody.innerHTML = "<p>Work key missing.</p>";
    return;
  }

  detailBody.innerHTML = "<p>Loading details...</p>";

  try {
    // 1) Work data (title + possible description)
    const workData = await fetch(`https://openlibrary.org${workKey}.json`).then(r => r.json());

    // 2) Get several editions and choose the best one
    const edData = await fetch(`https://openlibrary.org${workKey}/editions.json?limit=25`)
      .then(r => r.json());

    let editionTitle   = workData?.title || fallbackTitle;
    let editionName    = "N/A";
    let publishYear    = "N/A";
    let ebookAvailable = "No / Not listed";

    // Start synopsis from work; we may override with edition/Google later
    let synopsis = extractDescription(workData?.description);

    if (edData?.entries?.length) {
      const ed = pickBestEdition(edData.entries);
      if (ed) {
        editionTitle   = ed.title || editionTitle;
        editionName    = pickEditionName(ed);
        publishYear    = pickPublishedYear(ed, workData);

        // Add/override synopsis if edition has one
        if (!synopsis) synopsis = extractDescription(ed.description);

        // Ebook detection: ocaid OR ebooks array OR non-empty formats object
        const hasOcaid    = !!ed.ocaid;
        const hasEbooks   = Array.isArray(ed.ebooks) && ed.ebooks.length > 0;
        const hasFormats  = ed.formats && typeof ed.formats === "object" && Object.keys(ed.formats).length > 0;
        ebookAvailable = (hasOcaid || hasEbooks || hasFormats) ? "Yes (via Open Library / IA)" : "No / Not listed";
      }
    }

    // 3) Fallback to Google Books description if OL has none
    if (!synopsis) {
      const gDesc = await fetchGoogleBooksDescription(editionTitle, authorName);
      if (gDesc) synopsis = gDesc;
    }
    if (!synopsis) synopsis = "No synopsis available.";

    // Tidy long text + toggle
    const cleanSynopsis = sanitizeSynopsis(synopsis);
    const short = cleanSynopsis.length > 900 ? `${cleanSynopsis.slice(0, 900)}…` : cleanSynopsis;
    const needToggle = cleanSynopsis.length > 900;

    detailBody.innerHTML = `
      <div class="label">Book title</div>
      <div><strong>${editionTitle}</strong></div>

      <div class="label">Author name</div>
      <div>${authorName}</div>

      <div class="label">Edition</div>
      <div>${editionName}</div>

      <div class="label">Published year</div>
      <div>${publishYear}</div>

      <div class="label">E-book available?</div>
      <div>${ebookAvailable}</div>

      <div class="label" style="margin-top:.6rem;">Synopsis</div>
      <div id="synopsisText">${short}</div>
      ${needToggle ? `<button id="synopsisToggle" class="small-btn" style="margin-top:.4rem;">Show more</button>` : ""}
    `;

    if (needToggle) {
      const btn = document.getElementById("synopsisToggle");
      const box = document.getElementById("synopsisText");
      let expanded = false;
      btn.addEventListener("click", () => {
        expanded = !expanded;
        box.textContent = expanded ? cleanSynopsis : short;
        btn.textContent = expanded ? "Show less" : "Show more";
      });
    }
  } catch (err) {
    console.error(err);
    detailBody.innerHTML = `
      <p>Could not load full details.</p>
      <p><strong>Title:</strong> ${fallbackTitle}</p>
      <p><strong>Author:</strong> ${authorName}</p>
    `;
  }
}


// ---- helpers ----
function extractDescription(desc) {
  if (!desc) return "";
  // OL boleh bagi string atau object { value: "..." }
  if (typeof desc === "string") return desc.trim();
  if (typeof desc === "object" && desc.value) return String(desc.value).trim();
  return "";
}

async function fetchGoogleBooksDescription(title, author) {
  try {
    const url = `https://www.googleapis.com/books/v1/volumes?q=intitle:${encodeURIComponent(title)}+inauthor:${encodeURIComponent(author)}&maxResults=1`;
    const data = await fetch(url).then(r => r.json());
    const txt = data?.items?.[0]?.volumeInfo?.description || "";
    return txt.trim();
  } catch (e) {
    console.warn("Google Books fallback failed", e);
    return "";
  }
}

function sanitizeSynopsis(txt) {
  try {
    return txt
      .replace(/<br\s*\/?>/gi, "\n")
      .replace(/<\/p>\s*<p>/gi, "\n\n")
      .replace(/<[^>]*>/g, "")
      .replace(/\s+\n/g, "\n")
      .replace(/\n{3,}/g, "\n\n")
      .trim();
  } catch {
    return txt || "";
  }
}

function cleanStr(v) {
  return (v ?? "").toString().trim();
}

function isMeaningful(v) {
  const s = cleanStr(v);
  if (!s) return false;
  const bad = ["a/u", "au", "n/a", "unknown", "-", "?", "unset"];
  if (bad.includes(s.toLowerCase())) return false;
  if (/^[a\/u\.]+$/i.test(s)) return false;   // A/U, A.U., AU
  return true;
}

function extractYear(any) {
  const s = cleanStr(any);
  const m = s.match(/(19|20)\d{2}/);          // first 4-digit year
  return m ? m[0] : "";
}

// score editions so we pick the richest one
function scoreEdition(ed) {
  let score = 0;
  if (isMeaningful(ed.edition_name)) score += 3;
  if (isMeaningful(ed.physical_format)) score += 2;
  if (Array.isArray(ed.publishers) && ed.publishers.length) score += 1;
  if (ed.ocaid) score += 1;                   // e-book available flag
  if (ed.formats && ed.formats.length) score += 1;
  if (extractYear(ed.publish_date) || ed.publish_year) score += 1;
  return score;
}

function pickBestEdition(entries = []) {
  if (!entries.length) return null;
  // try to pick the one with the most useful fields
  return entries
    .slice(0, 15)                              // don’t scan the whole list
    .sort((a, b) => scoreEdition(b) - scoreEdition(a))[0];
}

function pickEditionName(ed) {
  const candidates = [
    ed.edition_name,
    ed.physical_format,
    Array.isArray(ed.publishers) ? ed.publishers[0] : ""
  ];
  const chosen = candidates.find(isMeaningful);
  return chosen || "N/A";
}

function pickPublishedYear(ed, workData) {
  return (
    extractYear(ed.publish_date) ||
    (Array.isArray(ed.publish_year) ? ed.publish_year[0] : ed.publish_year) ||
    cleanStr(workData?.first_publish_date).slice(0, 4) ||
    extractYear(workData?.description?.value || workData?.description) ||
    "N/A"
  );
}


// --------------- popup shared -------------
function showPopup(message) {
  const popup = document.getElementById("popup");
  if (!popup) return;
  popup.textContent = message;
  popup.classList.add("show");
  setTimeout(() => popup.classList.remove("show"), 2300);
}
