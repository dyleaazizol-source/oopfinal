const fs = require("fs");
const path = require("path");

// path to file data
const dataFile = path.join(__dirname, "..", "data", "readinglist.json");

if (!fs.existsSync(dataFile)) {
 fs.writeFileSync(dataFile, "[]");
}

// helper
function loadReadingList() {
 try {
   const raw = fs.readFileSync(dataFile, "utf8");
   return JSON.parse(raw || "[]");
 } catch (err) {
   console.warn("[search] failed to read", err);
   return [];
 }
}

function saveReadingList(list) {
 try {
   fs.writeFileSync(dataFile, JSON.stringify(list, null, 2));
 } catch (err) {
   console.warn("[search] failed to write", err);
 }
}

// ------ elements ------
const input = document.getElementById("authorInput");
const btn = document.getElementById("searchBtn");
const statusEl = document.getElementById("searchStatus");
const resultsBox = document.getElementById("authorResults");
const authorList = document.getElementById("authorList");
const featuredGrid = document.getElementById("featuredGrid");

// search author
btn.addEventListener("click", () => {
 const q = input.value.trim();
 if (!q) {
   statusEl.textContent = "Please enter an author name.";
   resultsBox.style.display = "none";
   return;
 }
 fetchAuthors(q);
});

// responsible for searching for authors using the Open Library API.
async function fetchAuthors(q) {
 statusEl.textContent = "Searching...";
 try {
   const res = await fetch(
     `https://openlibrary.org/search/authors.json?q=${encodeURIComponent(q)}`
   );
   const data = await res.json();
   if (!data || !data.docs || data.docs.length === 0) {
     statusEl.textContent = "No authors found.";
     resultsBox.style.display = "none";
     return;
   }
   authorList.innerHTML = "";
   data.docs.slice(0, 10).forEach((au) => {
     const name = au.name || "Unknown";
     const birth = au.birth_date ? ` (${au.birth_date})` : "";
     const div = document.createElement("div");
     div.className = "list-item";
     div.innerHTML = `
       <div>
         <strong>${name}</strong>${birth}
         <div style="font-size:.7rem;color:#8a7a67;">Key: ${au.key}</div>
       </div>
       <button class="btn" data-key="${au.key}" data-name="${name}">View Books</button>
     `;
     authorList.appendChild(div);
   });
   resultsBox.style.display = "block";
   statusEl.textContent = `Found ${data.docs.length} authors. Showing top 10.`;
   document.querySelectorAll("[data-key]").forEach((b) => {
     b.addEventListener("click", () => {
       const key = b.getAttribute("data-key");
       const name = b.getAttribute("data-name");
       window.location.href = `author.html?key=${encodeURIComponent(
         key
       )}&name=${encodeURIComponent(name)}`;
     });
   });
 } catch (err) {
   console.error(err);
   statusEl.textContent = "Error searching author.";
   resultsBox.style.display = "none";
 }
}

// featured books 
const FEATURED_BOOKS = [
 {
   title: "The Secret Garden",
   author: "Frances H. Burnett",
   year: "1911",
   cover: "https://covers.openlibrary.org/b/id/8226196-M.jpg",
 },
 {
   title: "Matilda",
   author: "Roald Dahl",
   year: "1988",
   cover: "https://covers.openlibrary.org/b/id/10523361-M.jpg",
 },
 {
   title: "Harry Potter and the Philosopher's Stone",
   author: "J.K. Rowling",
   year: "1997",
   cover: "https://covers.openlibrary.org/b/id/7884866-M.jpg",
 },
 {
   title: "Pride and Prejudice",
   author: "Jane Austen",
   year: "1813",
   cover: "https://covers.openlibrary.org/b/id/8091016-M.jpg",
 },
 {
   title: "The Chronicles of Narnia",
   author: "C.S. Lewis",
   year: "1950",
   cover: "https://covers.openlibrary.org/b/id/240726-M.jpg",
 },
];

function renderFeatured() {
  if (!featuredGrid) return;
  featuredGrid.innerHTML = "";

  FEATURED_BOOKS.forEach((bk) => {
    const card = document.createElement("div");
    card.className = "featured-card";
    card.innerHTML = `
      <div class="featured-cover">
        ${bk.cover ? `<img src="${bk.cover}" alt="${bk.title}">` : "No cover"}
      </div>
      <div class="featured-body">
        <div class="featured-title">${bk.title}</div>
        <div class="featured-meta">${bk.author}</div>
        <div class="featured-meta">Published: ${bk.year}</div>
        <div style="display:flex;gap:.5rem;margin-top:.4rem;">
          <button type="button" class="featured-btn add-btn">Add to list</button>
          <button type="button" class="featured-btn view-btn">View</button>
        </div>
      </div>
    `;
    featuredGrid.appendChild(card);

    // add
    card.querySelector(".add-btn").addEventListener("click", () => addFromFeatured(bk));

    // view 
    card.querySelector(".view-btn").addEventListener("click", async () => {
      const workKey = await getWorkKeyByTitleAuthor(bk.title, bk.author);
      if (!workKey) {
        showDetailPopup({
          title: bk.title,
          author: bk.author,
          edition: "N/A",
          year: bk.year || "N/A",
          ebook: "Unknown",
          synopsis: "No synopsis available."
        });
        return;
      }
      const detail = await fetchBookDetailByWorkKey(workKey, bk.title, bk.author);
      showDetailPopup(detail);
    });
  });
}

// to fetch information from API based on the book title and author name
async function getWorkKeyByTitleAuthor(title, author) {
  try {
    const url = `https://openlibrary.org/search.json?title=${encodeURIComponent(title)}&author=${encodeURIComponent(author)}&limit=1`;
    const data = await fetch(url).then(r => r.json());
    const doc = data?.docs?.[0];
    return doc?.key || null;
  } catch (e) {
    console.warn("getWorkKeyByTitleAuthor fail", e);
    return null;
  }
}

// to fetch detailed information about a book from API using the work key
async function fetchBookDetailByWorkKey(workKey, fallbackTitle, fallbackAuthor) {
  try {
    const workData = await fetch(`https://openlibrary.org${workKey}.json`).then(r => r.json());
    const edData   = await fetch(`https://openlibrary.org${workKey}/editions.json?limit=1`).then(r => r.json());

    let title   = workData?.title || fallbackTitle || "Selected Book";
    let year    = "N/A";
    let edition = "N/A";
    let ebook   = "Not available";
    let synopsis = extractDescription(workData?.description);

    if (edData?.entries?.length) {
      const ed = edData.entries[0];
      title   = ed.title || title;
      year    = ed.publish_date || ed.publish_year || "N/A";
      edition = ed.edition_name || "N/A";
      if (!synopsis) synopsis = extractDescription(ed.description);

      const hasOcaid   = !!ed.ocaid;
      const hasEbooks  = Array.isArray(ed.ebooks) && ed.ebooks.length > 0;
      const hasFormats = ed.formats && typeof ed.formats === "object" && Object.keys(ed.formats).length > 0;
      ebook = (hasOcaid || hasEbooks || hasFormats) ? "Yes (via Open Library / IA)" : "No / Not listed";
    }

    if (!synopsis) {
      const gDesc = await fetchGoogleBooksDescription(title, fallbackAuthor || author);
      if (gDesc) synopsis = gDesc;
    }
    if (!synopsis) synopsis = "No synopsis available.";

    return { title, author: fallbackAuthor, edition, year, ebook, synopsis: sanitizeSynopsis(synopsis) };
  } catch (e) {
    console.warn("fetchBookDetailByWorkKey fail", e);
    return { title: fallbackTitle, author: fallbackAuthor, edition: "N/A", year: "N/A", ebook: "Unknown", synopsis: "No synopsis available." };
  }
}

// 3) show popup modal details
function showDetailPopup(detail) {
  const modal = document.getElementById("bookModal");
  const body  = document.getElementById("modalBody");
  const close = document.getElementById("modalClose");

  if (!modal || !body || !close) return;

  const short = detail.synopsis.length > 900 ? `${detail.synopsis.slice(0,900)}…` : detail.synopsis;
  const needToggle = detail.synopsis.length > 900;

  body.innerHTML = `
    <div style="display:flex;flex-direction:column;gap:.4rem;">
      <div>
        <div class="label" style="font-weight:600;color:#5a4635;">📘 Book Title</div>
        <div style="font-size:1.05rem;font-weight:700;color:#3b2d20;">${detail.title}</div>
      </div>

      <div>
        <div class="label" style="font-weight:600;color:#5a4635;">👤 Author</div>
        <div>${detail.author || "-"}</div>
      </div>

      <div style="display:flex;gap:2rem;flex-wrap:wrap;">
        <div>
          <div class="label" style="font-weight:600;color:#5a4635;">🪶 Edition</div>
          <div>${detail.edition}</div>
        </div>
        <div>
          <div class="label" style="font-weight:600;color:#5a4635;">📅 Year</div>
          <div>${detail.year}</div>
        </div>
        <div>
          <div class="label" style="font-weight:600;color:#5a4635;">💾 E-book</div>
          <div>${detail.ebook}</div>
        </div>
      </div>

      <div>
        <div class="label" style="font-weight:600;color:#5a4635;margin-top:.6rem;">📝 Synopsis</div>
        <div id="synopsisText" style="margin-top:.2rem;text-align:justify;line-height:1.6;">
          ${short}
        </div>
        ${needToggle ? `<button id="synopsisToggle" class="small-btn" style="margin-top:.6rem;">Show more</button>` : ""}
      </div>
    </div>
  `;

  if (needToggle) {
    const btn = document.getElementById("synopsisToggle");
    const box = document.getElementById("synopsisText");
    let expanded = false;
    btn.addEventListener("click", () => {
      expanded = !expanded;
      box.textContent = expanded ? detail.synopsis : short;
      btn.textContent = expanded ? "Show less" : "Show more";
    });
  }

  modal.style.display = "flex";
  close.onclick = () => (modal.style.display = "none");
  modal.onclick = (e) => {
    if (e.target === modal) modal.style.display = "none";
  };
}

function extractDescription(desc) {
  if (!desc) return "";
  if (typeof desc === "string") return desc.trim();
  if (typeof desc === "object" && desc.value) return String(desc.value).trim();
  return "";
}
async function fetchGoogleBooksDescription(title, author) {
  try {
    const url = `https://www.googleapis.com/books/v1/volumes?q=intitle:${encodeURIComponent(title)}+inauthor:${encodeURIComponent(author || "")}&maxResults=1`;
    const data = await fetch(url).then(r => r.json());
    return (data?.items?.[0]?.volumeInfo?.description || "").trim();
  } catch { return ""; }
}

function sanitizeSynopsis(txt) {
  try {
    return txt.replace(/<br\s*\/?>/gi, "\n")
              .replace(/<\/p>\s*<p>/gi, "\n\n")
              .replace(/<[^>]*>/g, "")
              .replace(/\s+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
  } catch { return txt || ""; }
}

function addFromFeatured(bk) {
 const list = loadReadingList();
 list.push({
   id: Date.now(),
   title: bk.title,
   author: bk.author,
   year: bk.year,
   status: "Not started",
   summary: "",
 });
 saveReadingList(list);
 showPopup(`"${bk.title}" added to your reading list.`);
}


// popup (share dengan style.css)
function showPopup(message) {
 const popup = document.getElementById("popup");
 if (!popup) return;
 popup.textContent = message;
 popup.classList.add("show");
 setTimeout(() => popup.classList.remove("show"), 2200);
}

// run
renderFeatured();