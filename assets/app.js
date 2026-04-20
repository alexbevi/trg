const manifestUrl = "assets/manifest.json";
const latin1 = new TextDecoder("windows-1252");
const utf8 = new TextDecoder("utf-8");

const els = {
  workspace: document.getElementById("workspace"),
  stats: document.getElementById("archiveStats"),
  path: document.getElementById("currentPath"),
  listingHead: document.getElementById("listingHead"),
  listing: document.getElementById("fileListing"),
  filter: document.getElementById("fileFilter"),
  pageContent: document.getElementById("pageContent"),
  tabs: Array.from(document.querySelectorAll("[data-page]")),
  archiveViewButtons: Array.from(document.querySelectorAll("[data-archive-view]")),
  resourceModal: document.getElementById("resourceModal"),
  resourceClose: document.getElementById("resourceClose"),
  viewerTitle: document.getElementById("viewerTitle"),
  viewerBody: document.getElementById("viewerBody"),
  downloadButton: document.getElementById("downloadButton"),
  lightbox: document.getElementById("lightbox"),
  lightboxImage: document.getElementById("lightboxImage"),
  lightboxCaption: document.getElementById("lightboxCaption"),
  lightboxClose: document.getElementById("lightboxClose"),
  lightboxPrev: document.getElementById("lightboxPrev"),
  lightboxNext: document.getElementById("lightboxNext")
};

const state = {
  manifest: null,
  tree: null,
  currentView: "ftp",
  currentPath: "data",
  currentFilter: "",
  reviewFacet: null,
  contributorSort: { field: "name", direction: "asc" },
  zipCache: new Map(),
  blobUrls: [],
  resourceReturnFocus: null,
  lightboxReturnFocus: null,
  lightboxItems: [],
  lightboxIndex: 0
};

const pages = {
  about: `
    <h2>The Reviewer's Guild</h2>
    <img src="assets/preview.jpg" alt="TRG review screenshot preview">
    <p>This mirror preserves TRG releases from the late 1990s and early 2000s: readers, creators, NFO files, review packages, and the compiled review files that circulated on public FTP sites.</p>
    <p>The files remain in their original archive layout. Reviews can be opened from loose .trg files or from inside ZIP packages.</p>
    <p>Replace this panel with your Game Over Online notes, memories, and publication context.</p>
  `,
  format: `
    <div id="formatMarkdown" class="markdown-content">
      <p>Loading TRG format notes...</p>
    </div>
  `,
  tools: `
    <h2>Creation Tools</h2>
    <p>ReviewCreator.zip contains the v4 authoring tool and HTML/TRG templates. ReviewCreator2.zip updates the creator with old-format import support. ReView.zip is the Reader 4 viewer package. ReviewInstaller.zip registers the viewer for .TRG files on Windows.</p>
    <p><a href="docs/TRG_PACKAGE_CREATION.md">Read the package notes</a></p>
  `,
  credits: `
    <h2>Preservation Notes</h2>
    <p>The archive reflects a public FTP mirror snapshot. Game screenshots and review text remain historical material from the original TRG releases.</p>
    <p>Game Over Online and The Reviewer's Guild context can be expanded here as more provenance is added.</p>
  `
};

init();

async function init() {
  bindUi();
  selectPage("about");

  try {
    const response = await fetch(manifestUrl);
    if (!response.ok) throw new Error(`Unable to load ${manifestUrl}`);
    state.manifest = await response.json();
    state.tree = buildTree(state.manifest);
    const stats = state.manifest.stats;
    els.stats.textContent = `${stats.files} files / ${stats.trgFiles} TRG / ${stats.zipFiles} ZIP / ${stats.reviews || 0} reviews`;
    renderDirectory("data");
  } catch (error) {
    els.stats.textContent = "Archive index unavailable";
    showError(error);
  }
}

function bindUi() {
  els.tabs.forEach((tab) => {
    tab.addEventListener("click", () => selectPage(tab.dataset.page));
  });

  els.archiveViewButtons.forEach((button) => {
    button.addEventListener("click", () => setArchiveView(button.dataset.archiveView));
  });

  bindResourceModal();
  bindLightbox();

  els.filter.addEventListener("input", () => {
    state.currentFilter = els.filter.value.trim().toLowerCase();
    renderCurrentView();
  });
}

function bindResourceModal() {
  els.resourceClose.addEventListener("click", closeResourceModal);
  els.resourceModal.addEventListener("click", (event) => {
    if (event.target === els.resourceModal) closeResourceModal();
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && els.lightbox.hidden && !els.resourceModal.hidden) {
      closeResourceModal();
    }
  });
}

function bindLightbox() {
  els.lightboxClose.addEventListener("click", closeLightbox);
  els.lightboxPrev.addEventListener("click", () => navigateLightbox(-1));
  els.lightboxNext.addEventListener("click", () => navigateLightbox(1));
  els.lightbox.addEventListener("click", (event) => {
    if (event.target === els.lightbox) closeLightbox();
  });
  document.addEventListener("keydown", (event) => {
    if (els.lightbox.hidden) return;
    if (event.key === "Escape") closeLightbox();
    if (event.key === "ArrowLeft") {
      event.preventDefault();
      navigateLightbox(-1);
    }
    if (event.key === "ArrowRight") {
      event.preventDefault();
      navigateLightbox(1);
    }
  });
}

function clamp(value, min, max) {
  return Math.min(Math.max(value, min), max);
}

function selectPage(page) {
  els.tabs.forEach((tab) => tab.classList.toggle("active", tab.dataset.page === page));
  els.pageContent.innerHTML = pages[page] || pages.about;
  if (page === "format") renderMarkdownDocument("docs/TRG_FORMAT.md", "formatMarkdown");
}

async function renderMarkdownDocument(path, targetId) {
  const target = document.getElementById(targetId);
  if (!target) return;

  try {
    const response = await fetch(path);
    if (!response.ok) throw new Error(`Unable to load ${path}`);
    target.innerHTML = markdownToHtml(await response.text());
  } catch (error) {
    target.innerHTML = `<div class="error-box">${escapeHtml(error.message || error)}</div>`;
  }
}

function markdownToHtml(markdown) {
  const lines = markdown.replace(/\r\n/g, "\n").replace(/\r/g, "\n").split("\n");
  const blocks = [];
  let index = 0;

  while (index < lines.length) {
    const line = lines[index];
    if (!line.trim()) {
      index += 1;
      continue;
    }

    if (line.startsWith("```")) {
      const language = line.slice(3).trim();
      const code = [];
      index += 1;
      while (index < lines.length && !lines[index].startsWith("```")) {
        code.push(lines[index]);
        index += 1;
      }
      index += 1;
      blocks.push(`<pre><code class="language-${escapeHtml(language || "text")}">${escapeHtml(code.join("\n"))}</code></pre>`);
      continue;
    }

    const heading = line.match(/^(#{1,4})\s+(.+)$/);
    if (heading) {
      const level = Math.min(heading[1].length + 1, 5);
      blocks.push(`<h${level}>${renderInlineMarkdown(heading[2])}</h${level}>`);
      index += 1;
      continue;
    }

    if (isMarkdownTable(lines, index)) {
      const tableLines = [];
      while (index < lines.length && /^\s*\|.*\|\s*$/.test(lines[index])) {
        tableLines.push(lines[index]);
        index += 1;
      }
      blocks.push(renderMarkdownTable(tableLines));
      continue;
    }

    const unordered = line.match(/^\s*-\s+(.+)$/);
    if (unordered) {
      const items = [];
      while (index < lines.length) {
        const match = lines[index].match(/^\s*-\s+(.+)$/);
        if (!match) break;
        items.push(`<li>${renderInlineMarkdown(match[1])}</li>`);
        index += 1;
      }
      blocks.push(`<ul>${items.join("")}</ul>`);
      continue;
    }

    const ordered = line.match(/^\s*\d+\.\s+(.+)$/);
    if (ordered) {
      const items = [];
      while (index < lines.length) {
        const match = lines[index].match(/^\s*\d+\.\s+(.+)$/);
        if (!match) break;
        items.push(`<li>${renderInlineMarkdown(match[1])}</li>`);
        index += 1;
      }
      blocks.push(`<ol>${items.join("")}</ol>`);
      continue;
    }

    const paragraph = [];
    while (
      index < lines.length &&
      lines[index].trim() &&
      !lines[index].startsWith("```") &&
      !/^(#{1,4})\s+/.test(lines[index]) &&
      !/^\s*(?:-|\d+\.)\s+/.test(lines[index]) &&
      !isMarkdownTable(lines, index)
    ) {
      paragraph.push(lines[index].trim());
      index += 1;
    }
    blocks.push(`<p>${renderInlineMarkdown(paragraph.join(" "))}</p>`);
  }

  return blocks.join("\n");
}

function isMarkdownTable(lines, index) {
  return Boolean(
    lines[index] &&
    lines[index + 1] &&
    /^\s*\|.*\|\s*$/.test(lines[index]) &&
    /^\s*\|?\s*:?-{3,}:?\s*(?:\|\s*:?-{3,}:?\s*)+\|?\s*$/.test(lines[index + 1])
  );
}

function renderMarkdownTable(lines) {
  const [headerLine, , ...bodyLines] = lines;
  const headers = splitMarkdownTableRow(headerLine);
  const rows = bodyLines.map(splitMarkdownTableRow);
  return `
    <table>
      <thead><tr>${headers.map((cell) => `<th>${renderInlineMarkdown(cell)}</th>`).join("")}</tr></thead>
      <tbody>${rows.map((row) => `<tr>${row.map((cell) => `<td>${renderInlineMarkdown(cell)}</td>`).join("")}</tr>`).join("")}</tbody>
    </table>
  `;
}

function splitMarkdownTableRow(line) {
  return line.trim().replace(/^\|/, "").replace(/\|$/, "").split("|").map((cell) => cell.trim());
}

function renderInlineMarkdown(value) {
  return escapeHtml(value)
    .replace(/`([^`]+)`/g, "<code>$1</code>")
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_match, label, href) => `<a href="${escapeHtml(href)}">${label}</a>`);
}

function setArchiveView(view) {
  state.currentView = ["reviews", "contributors"].includes(view) ? view : "ftp";
  state.reviewFacet = state.currentView === "reviews" ? state.reviewFacet : null;
  els.archiveViewButtons.forEach((button) => {
    button.classList.toggle("active", button.dataset.archiveView === state.currentView);
  });
  if (state.currentView === "reviews") els.filter.placeholder = "reviewer, publisher, packager";
  else if (state.currentView === "contributors") els.filter.placeholder = "contributor";
  else els.filter.placeholder = "quake, nfo, reader";
  renderCurrentView();
}

function renderCurrentView() {
  if (state.currentView === "reviews") renderReviews();
  else if (state.currentView === "contributors") renderContributors();
  else renderDirectory(state.currentPath);
}

function renderListingHeader(labels) {
  const row = document.createElement("tr");
  for (const label of labels) {
    const th = document.createElement("th");
    th.textContent = label;
    row.append(th);
  }
  els.listingHead.textContent = "";
  els.listingHead.append(row);
}

function buildTree(manifest) {
  const root = { kind: "dir", name: "data", path: "data", children: new Map() };
  const directories = Array.isArray(manifest) ? [] : manifest.directories || [];
  const files = Array.isArray(manifest) ? manifest : manifest.files || [];

  for (const directory of directories) {
    ensureDirectory(root, directory.path, directory);
  }

  for (const file of files) {
    const parts = file.path.split("/");
    const cursor = ensureDirectory(root, parts.slice(0, -1).join("/"));
    cursor.children.set(parts[parts.length - 1], { kind: "file", ...file });
  }

  return root;
}

function ensureDirectory(root, path, metadata = {}) {
  if (!path || path === "data") return root;

  const parts = path.split("/");
  let cursor = root;
  for (let i = 1; i < parts.length; i++) {
    const part = parts[i];
    const currentPath = parts.slice(0, i + 1).join("/");
    let child = cursor.children.get(part);
    if (!child || child.kind !== "dir") {
      child = { kind: "dir", name: part, path: currentPath, children: new Map() };
      cursor.children.set(part, child);
    }
    if (currentPath === path && metadata.modified) {
      child.modified = metadata.modified;
    }
    cursor = child;
  }
  return cursor;
}

function getNode(path) {
  if (path === "data") return state.tree;
  const parts = path.split("/").slice(1);
  let cursor = state.tree;
  for (const part of parts) {
    cursor = cursor?.children?.get(part);
    if (!cursor) return null;
  }
  return cursor;
}

function renderDirectory(path) {
  state.currentPath = path;
  const node = getNode(path);
  renderListingHeader(["Name", "Type", "Size", "Modified"]);
  els.path.textContent = `/${path}`;
  els.listing.textContent = "";

  if (!node) {
    showError(new Error(`Missing directory: ${path}`));
    return;
  }

  const rows = [];
  if (path !== "data") {
    rows.push({ kind: "parent", name: "..", path: parentPath(path) });
  }

  const children = Array.from(node.children.values())
    .filter((item) => !state.currentFilter || item.name.toLowerCase().includes(state.currentFilter) || item.path.toLowerCase().includes(state.currentFilter))
    .sort((a, b) => {
      if (a.kind !== b.kind) return a.kind === "dir" ? -1 : 1;
      return a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: "base" });
    });

  rows.push(...children);

  const fragment = document.createDocumentFragment();
  for (const item of rows) {
    const row = document.createElement("tr");
    const nameCell = document.createElement("td");
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = displayName(item);
    button.className = nameClass(item);
    button.addEventListener("click", () => {
      if (item.kind === "dir" || item.kind === "parent") renderDirectory(item.path);
      else loadResource(item);
    });
    nameCell.append(button);
    row.append(
      nameCell,
      cell(typeLabel(item)),
      cell(sizeLabel(item.size)),
      cell(item.modified || "")
    );
    fragment.append(row);
  }
  els.listing.append(fragment);
}

function renderReviews() {
  renderListingHeader(["Game", "Publisher", "Reviewed By", "Release Date", "Packaged By", "ZIP"]);
  els.path.textContent = state.reviewFacet ? `/reviews/${state.reviewFacet.field}:${state.reviewFacet.value}` : "/reviews";
  els.listing.textContent = "";

  const reviews = filteredReviews();
  const summary = document.createElement("tr");
  summary.className = "review-summary-row";
  const summaryCell = document.createElement("td");
  summaryCell.colSpan = 6;
  summaryCell.append(`${reviews.length} review${reviews.length === 1 ? "" : "s"} indexed from ZIP NFO files`);
  if (state.reviewFacet) {
    summaryCell.append(" ");
    const clear = document.createElement("button");
    clear.type = "button";
    clear.className = "review-clear-button";
    clear.textContent = `clear ${state.reviewFacet.value}`;
    clear.addEventListener("click", () => {
      state.reviewFacet = null;
      renderReviews();
    });
    summaryCell.append(clear);
  }
  summary.append(summaryCell);
  els.listing.append(summary);

  const fragment = document.createDocumentFragment();
  for (const review of reviews) {
    const row = document.createElement("tr");
    row.className = "review-row";
    row.append(
      reviewOpenCell(review.game, review),
      reviewFilterCell("publisher", review.publisher),
      reviewFilterCell("reviewer", review.reviewer),
      cell(review.releaseDate || "-"),
      reviewFilterCell("packager", review.packager),
      reviewOpenCell(review.zipName, review)
    );
    fragment.append(row);
  }
  els.listing.append(fragment);
}

function filteredReviews() {
  const query = state.currentFilter;
  return (state.manifest.reviews || [])
    .filter((review) => {
      if (!state.reviewFacet) return true;
      return reviewMatchesFacet(review, state.reviewFacet);
    })
    .filter((review) => {
      if (!query) return true;
      return [
        review.game,
        review.nfoTitle,
        review.publisher,
        review.reviewer,
        review.releaseDate,
        review.packager,
        review.zipName,
        review.zipPath,
        review.nfoEntry
      ].join(" ").toLowerCase().includes(query);
    });
}

function reviewMatchesFacet(review, facet) {
  if (facet.mode === "contributor") {
    return contributorNames(review[facet.field]).some((name) => normalizeFacet(name) === normalizeFacet(facet.value));
  }
  return normalizeFacet(review[facet.field]) === normalizeFacet(facet.value);
}

function renderContributors() {
  renderContributorsHeader();
  els.path.textContent = "/contributors";
  els.listing.textContent = "";

  const contributors = filteredContributors();
  const summary = document.createElement("tr");
  summary.className = "review-summary-row";
  const summaryCell = document.createElement("td");
  summaryCell.colSpan = 3;
  summaryCell.textContent = `${contributors.length} contributor${contributors.length === 1 ? "" : "s"} from review NFO metadata`;
  summary.append(summaryCell);
  els.listing.append(summary);

  const fragment = document.createDocumentFragment();
  for (const contributor of contributors) {
    const row = document.createElement("tr");
    row.append(
      cell(contributor.name),
      contributorCountCell("reviewer", contributor.name, contributor.reviewCount),
      contributorCountCell("packager", contributor.name, contributor.packagerCount)
    );
    fragment.append(row);
  }
  els.listing.append(fragment);
}

function filteredContributors() {
  const query = state.currentFilter;
  return buildContributors()
    .filter((contributor) => !query || contributor.name.toLowerCase().includes(query))
    .sort(compareContributors);
}

function renderContributorsHeader() {
  const row = document.createElement("tr");
  row.append(
    headerCell("Contributor"),
    contributorSortHeader("Reviews", "reviewCount"),
    contributorSortHeader("Packager", "packagerCount")
  );
  els.listingHead.textContent = "";
  els.listingHead.append(row);
}

function headerCell(label) {
  const th = document.createElement("th");
  th.textContent = label;
  return th;
}

function contributorSortHeader(label, field) {
  const th = document.createElement("th");
  th.className = "review-count-cell";
  const active = state.contributorSort.field === field;
  th.setAttribute("aria-sort", active ? (state.contributorSort.direction === "desc" ? "descending" : "ascending") : "none");

  const button = document.createElement("button");
  button.type = "button";
  button.className = active ? "contributor-sort-button active" : "contributor-sort-button";
  button.textContent = label;
  if (active) {
    const icon = document.createElement("span");
    icon.className = "sort-icon";
    icon.setAttribute("aria-hidden", "true");
    icon.textContent = state.contributorSort.direction === "desc" ? "▼" : "▲";
    button.append(" ", icon);
  }
  button.addEventListener("click", () => {
    if (state.contributorSort.field === field) {
      state.contributorSort.direction = state.contributorSort.direction === "desc" ? "asc" : "desc";
    } else {
      state.contributorSort = { field, direction: "desc" };
    }
    renderContributors();
  });
  th.append(button);
  return th;
}

function compareContributors(a, b) {
  const { field, direction } = state.contributorSort;
  if (field === "reviewCount" || field === "packagerCount") {
    const diff = a[field] - b[field];
    if (diff !== 0) return direction === "desc" ? -diff : diff;
  }
  return a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: "base" });
}

function buildContributors() {
  const contributors = new Map();
  for (const review of state.manifest.reviews || []) {
    addContributorRoles(contributors, review.reviewer, "reviewer", review.zipPath);
    addContributorRoles(contributors, review.packager, "packager", review.zipPath);
  }
  return Array.from(contributors.values()).map((contributor) => ({
    name: contributor.name,
    reviewCount: contributor.reviewer.size,
    packagerCount: contributor.packager.size
  }));
}

function addContributorRoles(contributors, value, role, zipPath) {
  for (const name of contributorNames(value)) {
    const key = normalizeFacet(name);
    if (!contributors.has(key)) {
      contributors.set(key, { name, reviewer: new Set(), packager: new Set() });
    }
    contributors.get(key)[role].add(zipPath);
  }
}

function contributorNames(value) {
  return Array.from(new Set(
    String(value || "")
      .split(/\s*(?:\/|\\|,|;|&|\+|\s+-\s+|\band\b)\s*/i)
      .map((name) => name.trim())
      .filter((name) => name && !/^(?:-|n\/a|none|unknown|\?)$/i.test(name))
  ));
}

function contributorCountCell(field, value, count) {
  const td = document.createElement("td");
  td.className = "review-count-cell";
  if (!count) {
    td.textContent = "0";
    return td;
  }

  const button = document.createElement("button");
  button.type = "button";
  button.className = "review-count-button";
  button.textContent = String(count);
  button.addEventListener("click", () => showReviewsForFacet(field, value, "contributor"));
  td.append(button);
  return td;
}

function reviewOpenCell(label, review) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "review-open-button";
  button.textContent = label || "-";
  button.title = review.nfoTitle ? `${review.nfoTitle} from ${review.nfoEntry}` : review.nfoEntry;
  button.addEventListener("click", () => {
    const zipItem = findManifestFile(review.zipPath);
    if (zipItem) loadResource(zipItem);
  });
  const td = document.createElement("td");
  td.append(button);
  return td;
}

function reviewFilterCell(field, value) {
  const td = document.createElement("td");
  if (!value) {
    td.textContent = "-";
    return td;
  }

  const button = document.createElement("button");
  button.type = "button";
  button.className = "review-filter-button";
  button.textContent = value;
  button.addEventListener("click", () => showReviewsForFacet(field, value));
  td.append(button);
  return td;
}

function showReviewsForFacet(field, value, mode = "exact") {
  state.reviewFacet = { field, value, mode };
  state.currentFilter = "";
  els.filter.value = "";
  setArchiveView("reviews");
}

function normalizeFacet(value) {
  return String(value || "").trim().toLowerCase();
}

function parentPath(path) {
  const parts = path.split("/");
  parts.pop();
  return parts.join("/") || "data";
}

function cell(text) {
  const td = document.createElement("td");
  td.textContent = text;
  return td;
}

function displayName(item) {
  if (item.kind === "dir") return `[DIR] ${item.name}`;
  if (item.kind === "parent") return "[DIR] ..";
  if (item.type === "zip") return `[ZIP] ${item.name}`;
  return item.name;
}

function nameClass(item) {
  if (item.kind === "dir" || item.kind === "parent") return "dir-name";
  if (item.type === "zip") return "zip-name";
  if (item.type === "trg") return "trg-name";
  if (item.type === "text" || item.type === "nfo") return "text-name";
  return "";
}

function typeLabel(item) {
  if (item.kind === "dir" || item.kind === "parent") return "<DIR>";
  if (item.type === "zip") return "ZIP";
  if (item.type === "trg") return "TRG";
  if (item.type === "nfo") return "NFO";
  if (item.type === "text") return "TEXT";
  if (item.type === "exe") return "EXE";
  return (item.ext || "BIN").toUpperCase();
}

function sizeLabel(size) {
  if (!Number.isFinite(size)) return "";
  if (size < 1024) return `${size} B`;
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`;
  return `${(size / (1024 * 1024)).toFixed(2)} MB`;
}

async function loadResource(item) {
  releaseBlobs();
  openResourceModal();
  renderViewerTitle(item);
  clearDownloadLink();
  if (item.zipPath) {
    setDownloadLink(item.parentZip || findManifestFile(item.zipPath));
  }
  els.viewerBody.innerHTML = `<div class="resource-meta">Loading ${escapeHtml(item.name || item.entryName)}...</div>`;

  try {
    if (item.type === "zip" && !item.zipPath) {
      setDownloadLink(item);
      renderZipContents(item);
      return;
    }

    const bytes = item.zipPath
      ? await extractZipEntry(item.zipPath, item.entryName)
      : await fetchBytes(item.path);

    if (item.type === "trg") renderTrg(bytes, item);
    else if (item.type === "nfo" || item.type === "text" || item.type === "html") renderText(bytes, item);
    else renderBinary(bytes, item);

    if (!item.zipPath) {
      setDownloadLink(item);
    }
  } catch (error) {
    showError(error);
  }
}

function openResourceModal() {
  if (els.resourceModal.hidden) {
    state.resourceReturnFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  }
  els.resourceModal.hidden = false;
  document.body.classList.add("resource-modal-open");
}

function closeResourceModal() {
  if (els.resourceModal.hidden) return;
  releaseBlobs();
  clearDownloadLink();
  els.resourceModal.hidden = true;
  els.viewerTitle.textContent = "No file selected";
  els.viewerBody.textContent = "";
  document.body.classList.remove("resource-modal-open");
  state.resourceReturnFocus?.focus?.();
  state.resourceReturnFocus = null;
}

function renderViewerTitle(item) {
  els.viewerTitle.textContent = "";

  if (!item.zipPath) {
    els.viewerTitle.textContent = item.path;
    return;
  }

  const zipItem = item.parentZip || findManifestFile(item.zipPath);
  const zipLabel = zipItem?.name || item.zipPath.split("/").pop() || item.zipPath;
  const zipButton = document.createElement("button");
  zipButton.type = "button";
  zipButton.className = "breadcrumb-button";
  zipButton.textContent = zipLabel;
  zipButton.addEventListener("click", () => {
    if (zipItem) loadResource(zipItem);
  });

  const separator = document.createElement("span");
  separator.className = "breadcrumb-separator";
  separator.textContent = " > ";

  const entry = document.createElement("span");
  entry.textContent = item.entryName || item.name || item.path;

  els.viewerTitle.append(zipButton, separator, entry);
}

function clearDownloadLink() {
  els.downloadButton.hidden = true;
  els.downloadButton.removeAttribute("href");
  els.downloadButton.removeAttribute("download");
}

function setDownloadLink(item) {
  if (!item?.path) {
    clearDownloadLink();
    return;
  }
  els.downloadButton.href = encodePath(item.path);
  els.downloadButton.setAttribute("download", item.name || item.path.split("/").pop() || "download");
  els.downloadButton.hidden = false;
}

function findManifestFile(path) {
  return state.manifest?.files?.find((file) => file.path === path) || null;
}

async function fetchBytes(path) {
  const response = await fetch(encodePath(path));
  if (!response.ok) throw new Error(`Fetch failed: ${path}`);
  return new Uint8Array(await response.arrayBuffer());
}

function encodePath(path) {
  return path.split("/").map(encodeURIComponent).join("/");
}

function renderZipContents(item) {
  const entries = (item.children || []).filter((entry) => !entry.directory);
  const trgCount = entries.filter((entry) => entry.type === "trg").length;
  const textCount = entries.filter((entry) => entry.type === "nfo" || entry.type === "text").length;
  els.viewerBody.innerHTML = `
    <div class="resource-meta">
      <div>${escapeHtml(item.path)}</div>
      <div>${entries.length} archived files, ${trgCount} TRG, ${textCount} text/NFO</div>
    </div>
    <div class="archive-entry-list" id="archiveEntryList"></div>
  `;

  const list = document.getElementById("archiveEntryList");
  for (const entry of entries) {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = `${entry.filename}   ${sizeLabel(entry.size)}`;
    button.addEventListener("click", () => loadResource({
      ...entry,
      name: entry.filename.split("/").pop(),
      path: `${item.path}!${entry.filename}`,
      zipPath: item.path,
      parentZip: item,
      entryName: entry.filename
    }));
    list.append(button);
  }
}

function renderText(bytes, item) {
  const ext = (item.ext || "").toLowerCase();
  const text = ext === "html" ? latin1.decode(bytes) : decodeCp437(bytes);
  els.viewerBody.innerHTML = `
    <div class="resource-meta">
      <div>${escapeHtml(item.path)}</div>
      <div>${sizeLabel(bytes.length)}</div>
    </div>
    <pre class="text-view">${escapeHtml(text)}</pre>
  `;
}

function renderBinary(bytes, item) {
  els.viewerBody.innerHTML = `
    <div class="resource-meta">
      <div>${escapeHtml(item.path)}</div>
      <div>${sizeLabel(bytes.length)}</div>
    </div>
    <p>This binary resource is preserved in the archive and may need external tools for inspection.</p>
  `;
}

function renderTrg(bytes, item) {
  const parsed = parseTrg(bytes);
  if (parsed.format === "v4-html") renderV4Trg(parsed, item);
  else renderLegacyTrg(parsed, item);
}

function parseTrg(bytes) {
  if (bytes.length >= 12) {
    const htmlLength = readU32(bytes, 0);
    if (htmlLength > 0 && htmlLength < bytes.length - 6 && asciiAt(bytes, 4, 6).toLowerCase() === "<html>") {
      return parseV4Trg(bytes, htmlLength);
    }
  }

  if (asciiAt(bytes, 0, 10) === "TRG Review") {
    return parseLegacyTrg(bytes);
  }

  throw new Error("Unknown TRG file signature");
}

function parseV4Trg(bytes, htmlLength) {
  const htmlStart = 4;
  const htmlEnd = htmlStart + htmlLength;
  const html = latin1.decode(bytes.slice(htmlStart, htmlEnd));
  let pos = htmlEnd;
  const imageCount = readU16(bytes, pos);
  pos += 2;
  const images = [];
  for (let i = 0; i < imageCount; i++) {
    const size = readU32(bytes, pos);
    pos += 4;
    if (size < 0 || pos + size > bytes.length) throw new Error(`Bad v4 JPEG length at image ${i}`);
    images.push(bytes.slice(pos, pos + size));
    pos += size;
  }
  return { format: "v4-html", htmlLength, imageCount, images, html };
}

function parseLegacyTrg(bytes) {
  let header;
  try {
    header = parseLegacyHeader(bytes);
  } catch (error) {
    const fallback = parseLegacyTrgFallback(bytes, {
      variant: "Legacy TRG",
      title: "",
      displayMode: null
    });
    fallback.parseWarning = error.message || String(error);
    return fallback;
  }

  try {
    const records = parseLegacyRecords(bytes, header.nextOffset);
    return {
      format: "legacy",
      variant: header.variant,
      title: header.title || "Untitled TRG Review",
      displayMode: header.displayMode,
      structured: true,
      reviews: records.reviews,
      reviewCount: records.reviewCount,
      imageCount: records.images.length,
      images: records.images
    };
  } catch (error) {
    const fallback = parseLegacyTrgFallback(bytes, header);
    fallback.parseWarning = error.message || String(error);
    return fallback;
  }
}

function parseLegacyHeader(bytes) {
  const firstField = readU32(bytes, 10);
  const shapeABlockLength = readU32(bytes, 14);

  // Ghidra shows this first field is a display flag; most files use 0, a few use 1.
  if (firstField <= 16 && isPlausibleLegacyTitleBlock(bytes, 18, shapeABlockLength)) {
    const title = readLegacyPascalBlock(bytes, 18, shapeABlockLength);
    return {
      variant: "Reader 1-3 legacy shape A",
      displayMode: firstField,
      title: title.value,
      nextOffset: title.nextOffset
    };
  }

  if (isPlausibleLegacyTitleBlock(bytes, 14, firstField)) {
    const title = readLegacyPascalBlock(bytes, 14, firstField);
    return {
      variant: "Legacy shape B",
      displayMode: null,
      title: title.value,
      nextOffset: title.nextOffset
    };
  }

  throw new Error("Unsupported legacy TRG header");
}

function isPlausibleLegacyTitleBlock(bytes, offset, blockLength) {
  if (!blockLength || blockLength < 2 || blockLength > 256) return false;
  if (offset + blockLength > bytes.length) return false;
  const textLength = bytes[offset] || 0;
  return textLength <= blockLength - 1;
}

function readLegacyPascalBlock(bytes, offset, blockLength) {
  const textLength = Math.min(bytes[offset] || 0, Math.max(0, blockLength - 1));
  const value = latin1.decode(bytes.slice(offset + 1, offset + 1 + textLength)).trim();
  return { value, nextOffset: offset + blockLength };
}

function parseLegacyRecords(bytes, startOffset) {
  let pos = startOffset;
  const reviewCount = readLegacyU32(bytes, pos, "review count");
  pos += 4;
  if (reviewCount < 0 || reviewCount > 64) throw new Error(`Implausible legacy review count: ${reviewCount}`);

  const reviews = [];
  for (let i = 0; i < reviewCount; i++) {
    ensureLegacyRange(bytes, pos, 100, `font record ${i + 1}`);
    const font = parseLegacyFontRecord(bytes.slice(pos, pos + 100));
    pos += 100;

    const streamLength = readLegacyU32(bytes, pos, `review stream length ${i + 1}`);
    pos += 4;
    ensureLegacyRange(bytes, pos, streamLength, `review stream ${i + 1}`);
    const stream = bytes.slice(pos, pos + streamLength);
    pos += streamLength;
    reviews.push(parseLegacyReviewStream(stream, font, i));
  }

  const screenshotCount = readLegacyU32(bytes, pos, "screenshot count");
  pos += 4;
  if (screenshotCount < 0 || screenshotCount > 256) throw new Error(`Implausible legacy screenshot count: ${screenshotCount}`);

  const images = [];
  for (let i = 0; i < screenshotCount; i++) {
    const length = readLegacyU32(bytes, pos, `screenshot length ${i + 1}`);
    pos += 4;
    ensureLegacyRange(bytes, pos, length, `screenshot ${i + 1}`);
    images.push(bytes.slice(pos, pos + length));
    pos += length;
  }

  return { reviews, reviewCount, images, nextOffset: pos };
}

function readLegacyU32(bytes, offset, label) {
  ensureLegacyRange(bytes, offset, 4, label);
  return readU32(bytes, offset);
}

function ensureLegacyRange(bytes, offset, length, label) {
  if (offset < 0 || length < 0 || offset + length > bytes.length) {
    throw new Error(`Truncated legacy ${label}`);
  }
}

function parseLegacyFontRecord(bytes) {
  const fields = latin1.decode(bytes).split("\r").slice(0, 7);
  return {
    name: cleanLegacyFontField(fields[0]),
    size: cleanLegacyFontField(fields[1]),
    color: cleanLegacyFontField(fields[2]),
    bold: fields[3] === "1",
    underline: fields[4] === "1",
    italic: fields[5] === "1",
    strikeout: fields[6] === "1"
  };
}

function cleanLegacyFontField(value = "") {
  return value.replace(/[^\x20-\x7e]/g, "").trim();
}

function parseLegacyReviewStream(bytes, font, index) {
  let text = latin1.decode(bytes).replace(/\0/g, "");
  let reviewer = "";
  let score = "";
  let hasHiddenMetadata = false;
  const metadata = text.match(/^\x01([^\x01\r\n]*)\x01([^\x01\r\n]*)\x01(?:\r?\n)?/);
  if (metadata) {
    reviewer = metadata[1].trim();
    score = metadata[2].trim();
    hasHiddenMetadata = true;
    text = text.slice(metadata[0].length);
  }

  return {
    index,
    font,
    reviewer,
    score,
    hasHiddenMetadata,
    text: cleanLegacyReviewText(text),
    byteLength: bytes.length
  };
}

function cleanLegacyReviewText(value) {
  return value
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{5,}/g, "\n\n\n")
    .trim();
}

function parseLegacyTrgFallback(bytes, header) {
  const firstJpeg = findJpegStart(bytes);
  const textArea = firstJpeg > 0 ? bytes.slice(0, firstJpeg) : bytes;
  const textBlocks = extractLegacyText(textArea, header.title);
  const images = scanJpegs(bytes).map(([start, end]) => bytes.slice(start, end));

  return {
    format: "legacy",
    variant: `${header.variant} heuristic fallback`,
    title: header.title || "Untitled TRG Review",
    displayMode: header.displayMode,
    structured: false,
    textBlocks,
    reviewCount: textBlocks.length,
    imageCount: images.length,
    images
  };
}

function renderV4Trg(parsed, item) {
  const urls = parsed.images.map((image) => makeBlobUrl(image, "image/jpeg"));
  setLightboxItems(urls);
  const doc = new DOMParser().parseFromString(parsed.html, "text/html");
  doc.querySelectorAll("script,noscript").forEach((node) => node.remove());
  stripUnsafeAttributes(doc);

  for (const img of Array.from(doc.images)) {
    const src = img.getAttribute("src") || "";
    const match = src.match(/(?:^|\/)Screen(?:TN)?(\d+)\.jpe?g$/i);
    if (match) {
      const index = Number(match[1]);
      const url = urls[index];
      if (url) {
        img.src = url;
        img.dataset.lightboxIndex = String(index);
        img.removeAttribute("width");
        img.removeAttribute("height");
      }
      continue;
    }
    const label = doc.createElement("span");
    label.textContent = img.getAttribute("alt") || src.split("/").pop() || "image";
    label.setAttribute("style", "display:inline-block;border:1px solid #555;padding:3px 6px;margin:2px;color:#d2b13f;background:#111;font:12px Courier New");
    img.replaceWith(label);
  }

  for (const link of Array.from(doc.links)) {
    const href = link.getAttribute("href") || "";
    const match = href.match(/(?:^|\/)Screen(\d+)\.jpe?g$/i);
    const index = match ? Number(match[1]) : -1;
    if (match && urls[index]) {
      link.href = "#";
      link.dataset.lightboxIndex = String(index);
      link.removeAttribute("target");
      link.removeAttribute("rel");
    } else if (/^https?:|^mailto:/i.test(href)) {
      link.target = "_blank";
      link.rel = "noopener";
    } else {
      link.removeAttribute("href");
    }
  }

  const style = doc.createElement("style");
  style.textContent = `
    body { background:#000 !important; color:#fff !important; font-family: Verdana, Arial, sans-serif; }
    img { max-width:100%; height:auto; }
    table { max-width:100%; }
    a { color:#6eb7ff; }
    img[data-lightbox-index], a[data-lightbox-index] { cursor: zoom-in; }
  `;
  doc.head.append(style);

  els.viewerBody.innerHTML = `
    <div class="resource-meta">
      <div>${escapeHtml(item.path)}</div>
      <div>TRG Reader 4 HTML container, ${parsed.imageCount} JPEG screenshot(s), ${sizeLabel(parsed.htmlLength)} HTML</div>
    </div>
  `;
  const frame = document.createElement("iframe");
  frame.className = "review-frame";
  frame.srcdoc = `<!doctype html>${doc.documentElement.outerHTML}`;
  frame.addEventListener("load", () => bindFrameLightbox(frame));
  els.viewerBody.append(frame);
}

function bindFrameLightbox(frame) {
  const doc = frame.contentDocument;
  if (!doc) return;

  doc.addEventListener("click", (event) => {
    const target = event.target.closest?.("[data-lightbox-index]");
    if (!target) return;

    event.preventDefault();
    openLightbox(Number(target.dataset.lightboxIndex));
  });

  doc.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !els.lightbox.hidden) closeLightbox();
    if (event.key === "ArrowLeft" && !els.lightbox.hidden) {
      event.preventDefault();
      navigateLightbox(-1);
    }
    if (event.key === "ArrowRight" && !els.lightbox.hidden) {
      event.preventDefault();
      navigateLightbox(1);
    }
  });
}

function stripUnsafeAttributes(doc) {
  for (const element of Array.from(doc.querySelectorAll("*"))) {
    for (const attribute of Array.from(element.attributes)) {
      const name = attribute.name.toLowerCase();
      const value = attribute.value.trim().toLowerCase();
      if (name.startsWith("on")) element.removeAttribute(attribute.name);
      if ((name === "href" || name === "src") && value.startsWith("javascript:")) {
        element.removeAttribute(attribute.name);
      }
    }
  }
}

function renderLegacyTrg(parsed, item) {
  const urls = parsed.images.map((image) => makeBlobUrl(image, "image/jpeg"));
  setLightboxItems(urls);
  const reviewContent = parsed.structured
    ? renderLegacyReviewRecords(parsed.reviews)
    : renderLegacyTextBlocks(parsed.textBlocks);

  const images = urls.length ? `<div class="image-grid" id="trgImageGrid"></div>` : "";
  const displayMode = parsed.displayMode === null || parsed.displayMode === undefined
    ? ""
    : `, display flag ${parsed.displayMode}`;
  const parseWarning = parsed.parseWarning
    ? `<div class="legacy-parse-warning">Structured legacy parse failed: ${escapeHtml(parsed.parseWarning)}. Showing recovered text and scanned JPEGs.</div>`
    : "";

  els.viewerBody.innerHTML = `
    <div class="resource-meta">
      <div>${escapeHtml(item.path)}</div>
      <div>${escapeHtml(parsed.variant)}${displayMode}, ${parsed.reviewCount} review record(s), ${parsed.imageCount} JPEG screenshot(s)</div>
    </div>
    <article class="legacy-review">
      <header class="legacy-review-heading">
        <h2>${escapeHtml(parsed.title)}</h2>
        <div class="legacy-review-summary">TRG Reader 1-3 binary review stream</div>
      </header>
      ${parseWarning}
      ${reviewContent}
      ${images}
    </article>
  `;

  const grid = document.getElementById("trgImageGrid");
  if (grid) renderLightboxImageGrid(grid, urls);
}

function renderLegacyReviewRecords(reviews = []) {
  if (!reviews.length) return "<pre>No review records were found in the legacy TRG stream.</pre>";

  return reviews.map((review) => {
    const meta = [
      review.reviewer ? ["Reviewer", review.reviewer] : null,
      review.score ? ["Score", review.score] : null,
      ["Font", formatLegacyFont(review.font)],
      ["Style", formatLegacyStyle(review.font)],
      ["Bytes", sizeLabel(review.byteLength)]
    ].filter(Boolean);
    const hidden = review.hasHiddenMetadata
      ? `<span title="Reader 3 strips this leading SOH-delimited reviewer and score line before display.">Reader 3 metadata</span>`
      : "";
    const metaHtml = meta.map(([label, value]) => (
      `<span><strong>${escapeHtml(label)}:</strong> ${escapeHtml(value)}</span>`
    )).join("");
    const body = review.text || "No readable review text was found in this record.";

    return `
      <section class="legacy-review-entry">
        <div class="legacy-review-entry-title">
          <h3>Review ${review.index + 1}</h3>
          ${hidden}
        </div>
        <div class="legacy-review-meta">${metaHtml}</div>
        <pre>${escapeHtml(body)}</pre>
      </section>
    `;
  }).join("");
}

function renderLegacyTextBlocks(blocks = []) {
  return blocks.length
    ? blocks.map((block) => `<pre>${escapeHtml(block)}</pre>`).join("")
    : "<pre>No readable review text block was found before the first JPEG.</pre>";
}

function formatLegacyFont(font = {}) {
  const name = font.name || "unknown";
  const size = font.size ? `${font.size} pt` : "unknown size";
  const color = font.color ? `, color ${font.color}` : "";
  return `${name}, ${size}${color}`;
}

function formatLegacyStyle(font = {}) {
  const styles = [];
  if (font.bold) styles.push("bold");
  if (font.underline) styles.push("underline");
  if (font.italic) styles.push("italic");
  if (font.strikeout) styles.push("strikeout");
  return styles.length ? styles.join(", ") : "normal";
}

function renderLightboxImageGrid(grid, urls) {
  urls.forEach((url, index) => {
    const button = document.createElement("button");
    const label = lightboxCaption(index);
    button.type = "button";
    button.className = "image-button";
    button.setAttribute("aria-label", `Open ${label}`);
    button.addEventListener("click", () => openLightbox(index));

    const image = document.createElement("img");
    image.src = url;
    image.alt = label;
    button.append(image);
    grid.append(button);
  });
}

function setLightboxItems(urls) {
  state.lightboxItems = urls.map((url, index) => ({
    url,
    caption: lightboxCaption(index, urls.length)
  }));
  state.lightboxIndex = 0;
}

function lightboxCaption(index, count = state.lightboxItems.length || 0) {
  return count > 1 ? `Screenshot ${index + 1} of ${count}` : `Screenshot ${index + 1}`;
}

function openLightbox(index) {
  if (!state.lightboxItems.length) return;
  const numericIndex = Number.isFinite(index) ? index : 0;
  state.lightboxIndex = clamp(numericIndex, 0, state.lightboxItems.length - 1);
  state.lightboxReturnFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  updateLightboxImage();
  els.lightbox.hidden = false;
  document.body.classList.add("lightbox-open");
  (state.lightboxItems.length > 1 ? els.lightboxNext : els.lightboxClose).focus();
}

function updateLightboxImage() {
  const item = state.lightboxItems[state.lightboxIndex];
  if (!item) return;

  els.lightboxImage.src = item.url;
  els.lightboxImage.alt = item.caption;
  els.lightboxCaption.textContent = item.caption;
  const multiple = state.lightboxItems.length > 1;
  els.lightboxPrev.hidden = !multiple;
  els.lightboxNext.hidden = !multiple;
}

function navigateLightbox(delta) {
  if (els.lightbox.hidden || state.lightboxItems.length < 2) return;
  const count = state.lightboxItems.length;
  state.lightboxIndex = (state.lightboxIndex + delta + count) % count;
  updateLightboxImage();
}

function closeLightbox() {
  if (els.lightbox.hidden) return;
  els.lightbox.hidden = true;
  els.lightboxImage.removeAttribute("src");
  els.lightboxImage.alt = "";
  els.lightboxCaption.textContent = "";
  document.body.classList.remove("lightbox-open");
  state.lightboxReturnFocus?.focus?.();
  state.lightboxReturnFocus = null;
}

function extractLegacyText(bytes, title) {
  const text = latin1.decode(bytes);
  const matches = text.match(/[\x09\x0a\x0d\x20-\x7e]{80,}/g) || [];
  const cleaned = [];
  const titlePlain = title.replace(/^\W+/, "").trim();

  for (let chunk of matches) {
    chunk = chunk
      .replace(/^(TRG Review|\W+)/, "")
      .replace(/(?:Arial|MS Sans Serif)\r10\r-13\r0\r0\r0\r0\r?/g, "\n\n")
      .replace(/\r\n/g, "\n")
      .replace(/\r/g, "\n")
      .replace(/\n{4,}/g, "\n\n\n")
      .trim();

    if (!chunk) continue;
    if (chunk === titlePlain) continue;
    if (chunk.length < 120 && !/review|rating|graphics|gameplay|released|publisher/i.test(chunk)) continue;
    if (/^(Arial|MS Sans Serif)\n10\n-13/.test(chunk)) continue;
    cleaned.push(chunk);
  }

  return cleaned;
}

function findJpegStart(bytes) {
  for (let i = 0; i < bytes.length - 2; i++) {
    if (bytes[i] === 0xff && bytes[i + 1] === 0xd8 && bytes[i + 2] === 0xff) return i;
  }
  return -1;
}

function scanJpegs(bytes) {
  const images = [];
  let pos = 0;
  while (pos < bytes.length - 4) {
    const start = findJpegStart(bytes.slice(pos));
    if (start < 0) break;
    const absStart = pos + start;
    let end = -1;
    for (let i = absStart + 2; i < bytes.length - 1; i++) {
      if (bytes[i] === 0xff && bytes[i + 1] === 0xd9) {
        end = i + 2;
        break;
      }
    }
    if (end < 0) break;
    images.push([absStart, end]);
    pos = end;
  }
  return images;
}

async function extractZipEntry(zipPath, entryName) {
  const archive = await loadZip(zipPath);
  const entry = archive.entries.get(entryName);
  if (!entry) throw new Error(`Missing ZIP entry: ${entryName}`);
  const local = archive.view;
  const localOffset = entry.localHeaderOffset;
  if (local.getUint32(localOffset, true) !== 0x04034b50) throw new Error(`Bad local header for ${entryName}`);
  const nameLength = local.getUint16(localOffset + 26, true);
  const extraLength = local.getUint16(localOffset + 28, true);
  const dataStart = localOffset + 30 + nameLength + extraLength;
  const compressed = archive.bytes.slice(dataStart, dataStart + entry.compressedSize);

  if (entry.method === 0) return compressed;
  if (entry.method !== 8) throw new Error(`Unsupported ZIP method ${entry.method}`);
  if (!("DecompressionStream" in window)) {
    throw new Error("This browser cannot inflate ZIP entries without DecompressionStream support");
  }

  const stream = new Blob([compressed]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

async function loadZip(path) {
  if (state.zipCache.has(path)) return state.zipCache.get(path);
  const bytes = await fetchBytes(path);
  const archive = parseZip(bytes);
  state.zipCache.set(path, archive);
  return archive;
}

function parseZip(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let eocd = -1;
  const min = Math.max(0, bytes.length - 0xffff - 22);
  for (let i = bytes.length - 22; i >= min; i--) {
    if (view.getUint32(i, true) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) throw new Error("ZIP end of central directory not found");

  const entryCount = view.getUint16(eocd + 10, true);
  const centralOffset = view.getUint32(eocd + 16, true);
  const entries = new Map();
  let pos = centralOffset;

  for (let i = 0; i < entryCount; i++) {
    if (view.getUint32(pos, true) !== 0x02014b50) throw new Error("Bad ZIP central directory");
    const method = view.getUint16(pos + 10, true);
    const compressedSize = view.getUint32(pos + 20, true);
    const size = view.getUint32(pos + 24, true);
    const nameLength = view.getUint16(pos + 28, true);
    const extraLength = view.getUint16(pos + 30, true);
    const commentLength = view.getUint16(pos + 32, true);
    const localHeaderOffset = view.getUint32(pos + 42, true);
    const filename = asciiAt(bytes, pos + 46, nameLength);
    entries.set(filename, { filename, method, compressedSize, size, localHeaderOffset });
    pos += 46 + nameLength + extraLength + commentLength;
  }

  return { bytes, view, entries };
}

function readU16(bytes, offset) {
  return bytes[offset] | (bytes[offset + 1] << 8);
}

function readU32(bytes, offset) {
  return (bytes[offset] | (bytes[offset + 1] << 8) | (bytes[offset + 2] << 16) | (bytes[offset + 3] << 24)) >>> 0;
}

function asciiAt(bytes, offset, length) {
  let value = "";
  for (let i = 0; i < length && offset + i < bytes.length; i++) value += String.fromCharCode(bytes[offset + i]);
  return value;
}

function makeBlobUrl(bytes, type) {
  const url = URL.createObjectURL(new Blob([bytes], { type }));
  state.blobUrls.push(url);
  return url;
}

function releaseBlobs() {
  closeLightbox();
  state.lightboxItems = [];
  state.lightboxIndex = 0;
  for (const url of state.blobUrls) URL.revokeObjectURL(url);
  state.blobUrls = [];
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (char) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    "\"": "&quot;",
    "'": "&#39;"
  }[char]));
}

function showError(error) {
  els.viewerTitle.textContent = "Error";
  els.viewerBody.innerHTML = `<div class="error-box">${escapeHtml(error.message || error)}</div>`;
}

const cp437 = [
  0x00c7,0x00fc,0x00e9,0x00e2,0x00e4,0x00e0,0x00e5,0x00e7,
  0x00ea,0x00eb,0x00e8,0x00ef,0x00ee,0x00ec,0x00c4,0x00c5,
  0x00c9,0x00e6,0x00c6,0x00f4,0x00f6,0x00f2,0x00fb,0x00f9,
  0x00ff,0x00d6,0x00dc,0x00a2,0x00a3,0x00a5,0x20a7,0x0192,
  0x00e1,0x00ed,0x00f3,0x00fa,0x00f1,0x00d1,0x00aa,0x00ba,
  0x00bf,0x2310,0x00ac,0x00bd,0x00bc,0x00a1,0x00ab,0x00bb,
  0x2591,0x2592,0x2593,0x2502,0x2524,0x2561,0x2562,0x2556,
  0x2555,0x2563,0x2551,0x2557,0x255d,0x255c,0x255b,0x2510,
  0x2514,0x2534,0x252c,0x251c,0x2500,0x253c,0x255e,0x255f,
  0x255a,0x2554,0x2569,0x2566,0x2560,0x2550,0x256c,0x2567,
  0x2568,0x2564,0x2565,0x2559,0x2558,0x2552,0x2553,0x256b,
  0x256a,0x2518,0x250c,0x2588,0x2584,0x258c,0x2590,0x2580,
  0x03b1,0x00df,0x0393,0x03c0,0x03a3,0x03c3,0x00b5,0x03c4,
  0x03a6,0x0398,0x03a9,0x03b4,0x221e,0x03c6,0x03b5,0x2229,
  0x2261,0x00b1,0x2265,0x2264,0x2320,0x2321,0x00f7,0x2248,
  0x00b0,0x2219,0x00b7,0x221a,0x207f,0x00b2,0x25a0,0x00a0
];

function decodeCp437(bytes) {
  let out = "";
  for (const byte of bytes) {
    if (byte < 128) out += String.fromCharCode(byte);
    else out += String.fromCodePoint(cp437[byte - 128]);
  }
  return out.replace(/\r\n/g, "\n").replace(/\r/g, "\n");
}
