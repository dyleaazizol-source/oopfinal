
const fs = require("fs");
const path = require("path");
const dataFile = path.join(__dirname, "..", "data", "readinglist.json");

if (!fs.existsSync(dataFile)) {
  fs.writeFileSync(dataFile, "[]");
}

let list = [];
const tbody = document.getElementById("listBody");
const emptyMsg = document.getElementById("emptyMsg");

// modal element
const modal = document.getElementById("editModal");
const editStatus = document.getElementById("editStatus");
const editSummary = document.getElementById("editSummary");
const saveEditBtn = document.getElementById("saveEditBtn");
const cancelEditBtn = document.getElementById("cancelEditBtn");

let editingId = null;

// load from a file
function loadList() {
  try {
    const raw = fs.readFileSync(dataFile, "utf8");
    list = JSON.parse(raw || "[]");
  } catch (err) {
    console.error("Failed to read file:", err);
    list = [];
  }
  renderList();
}
// to save a file
function saveList() {
  try {
    fs.writeFileSync(dataFile, JSON.stringify(list, null, 2));
  } catch (err) {
    console.error("Failed to save file:", err);
  }
}

// render table for display
function renderList() {
  tbody.innerHTML = "";
  if (!list || list.length === 0) {
    emptyMsg.style.display = "block";
    return;
  }
  emptyMsg.style.display = "none";

  list.forEach((item) => {
    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td>${item.title}</td>
      <td>${item.author}</td>
      <td>${item.year || "N/A"}</td>
      <td>${item.status || "Not started"}</td>
      <td style="max-width:180px;">${item.summary || "No summary yet"}</td>
      <td>
        ${
          item.status !== "Finished"
            ? `<button class="action-btn action-mark" data-id="${item.id}">Mark as Read</button>`
            : `<span style="color:var(--success);font-weight:600;">✔ Read</span>`
        }
        <button class="action-btn action-edit" data-id="${item.id}">Edit</button>
        <button class="action-btn action-del" data-id="${item.id}">Delete</button>
      </td>
    `;
    tbody.appendChild(tr);
  });

  document.querySelectorAll(".action-edit").forEach((btn) =>
    btn.addEventListener("click", () => openEditModal(Number(btn.dataset.id)))
  );

  document.querySelectorAll(".action-del").forEach((btn) =>
    btn.addEventListener("click", () => deleteItem(Number(btn.dataset.id)))
  );

  // MARK AS READ
  document.querySelectorAll(".action-mark").forEach((btn) =>
    btn.addEventListener("click", () => markAsRead(Number(btn.dataset.id)))
  );
}

// edit function
function openEditModal(id) {
  const item = list.find((b) => b.id === id);
  if (!item) return;
  editingId = id;
  editStatus.value = item.status || "Not started";
  editSummary.value = item.summary || "";
  modal.style.display = "flex";
}

function markAsRead(id) {
  const idx = list.findIndex((b) => b.id === id);
  if (idx !== -1) {
    list[idx].status = "Finished";
    saveList();
    renderList();
    showPopup(`"${list[idx].title}" marked as read ✅`);
  }
}

function closeModal() {
  modal.style.display = "none";
  editingId = null;
}

saveEditBtn.addEventListener("click", () => {
  if (editingId == null) return;
  const idx = list.findIndex((b) => b.id === editingId);
  if (idx !== -1) {
    list[idx].status = editStatus.value;
    list[idx].summary = editSummary.value;
    saveList();   // simpan ke JSON file
    renderList();
  }
  closeModal();
});

cancelEditBtn.addEventListener("click", closeModal);

// delete function
function deleteItem(id) {
  const item = list.find((b) => b.id === id);
  if (!item) return;
  list = list.filter((b) => b.id !== id); // to remove item from list
  saveList();   // save the updated list to the file
  renderList();
  // Show popup message
  showPopup(`"${item.title}" has been deleted from your Reading List.`);
}

loadList();

// popup for success 
function showPopup(message) {
  const popup = document.getElementById("popup");
  if (!popup) return;
  popup.textContent = message;
  popup.classList.add("show");
  
  // Hide the popup after 2.3 seconds
  setTimeout(() => popup.classList.remove("show"), 2300);
}

// check if book already in reading list
function isBookInList(title, author) {
  const list = loadReadingList();
  return list.some(b => b.title === title && b.author === author);
}

