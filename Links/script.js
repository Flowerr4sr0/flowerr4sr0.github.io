const CONFIG = {
  dataFile: "/_links"
};

const categoriesElement = document.getElementById("categories");
const linksElement = document.getElementById("links");
const resultsInfo = document.getElementById("results-info");

let categories = [];
let links = [];
let activeCategory = "all";

/* PARSE FIELDS */

function parseFields(line) {
  const matches = [...line.matchAll(/\[([^\]]*)\]/g)];

  if (matches.map(match => match[0]).join("") !== line.slice(1)) {
    return [];
  }

  return matches.map(match => match[1]);
}

/* LOAD DATA */

async function loadLinks() {
  try {
    const response = await fetch(CONFIG.dataFile, {
      cache: "no-store"
    });

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }

    const content = await response.text();

    categories = [];
    links = [];

    for (const rawLine of content.split(/\r?\n/)) {
      const line = rawLine.trim();

      if (!line || line.startsWith("#")) continue;

      const record = line[0];
      const fields = parseFields(line);

      // CATEGORY
      if (
        record === "c" &&
        (fields.length === 2 || fields.length === 3)
      ) {
        const [name, id, domainList = ""] = fields;

        if (!name || !id) continue;

        categories.push({
          name,
          id,
          domains: domainList
            .split("|")
            .map(domain => domain.trim().toLowerCase())
            .filter(Boolean)
        });
      }

      // LINK
      if (record === "l" && fields.length === 6) {
        const [
          categoryIDs,
          name,
          icon,
          url,
          description,
          type
        ] = fields;

        if (!name || !url) continue;

        links.push({
          categories: categoryIDs
            .split("|")
            .map(id => id.trim())
            .filter(Boolean),
          name,
          icon,
          url,
          description,
          type
        });
      }
    }

    renderCategories();
    renderLinks();

  } catch (error) {
    console.error("Links loading error:", error);

    categoriesElement.innerHTML = "";
    resultsInfo.textContent = "Unable to load links.";
    linksElement.innerHTML = "";

    const message = document.createElement("div");
    message.className = "empty";
    message.textContent =
      "Unable to load /_links. Check that the file exists.";

    linksElement.appendChild(message);
  }
}

/* URL HELPERS */

function safeURL(value) {
  try {
    const parsed = new URL(value);

    if (!["http:", "https:"].includes(parsed.protocol)) {
      return null;
    }

    return parsed.href;
  } catch {
    return null;
  }
}

/* WILDCARD MATCHING */

function wildcardToRegex(pattern) {
  const escaped = pattern.replace(
    /[.+?^${}()|[\]\\]/g,
    "\\$&"
  );

  return new RegExp(
    "^" + escaped.replace(/\*/g, ".*") + "$",
    "i"
  );
}

/* CATEGORY MATCHING */

function matchesCategory(link, category) {
  // Manual category ID matching
  if (link.categories.includes(category.id)) {
    return true;
  }

  let url;

  try {
    url = new URL(link.url);
  } catch {
    return false;
  }

  const hostname = url.hostname.toLowerCase();
  const pathname = url.pathname;

  return category.domains.some(pattern => {
    pattern = pattern.trim().toLowerCase();

    if (!pattern) return false;

    // Patterns without * match exact hostnames
    if (!pattern.includes("*")) {
      return hostname === pattern;
    }

    // Wildcards can match hostname and path
    const target = hostname + pathname;

    return wildcardToRegex(pattern).test(target);
  });
}

/* RENDER CATEGORIES */

function renderCategories() {
  categoriesElement.innerHTML = "";

  const allButton = document.createElement("button");

  allButton.className = "category";
  allButton.textContent = "All";
  allButton.dataset.category = "all";

  allButton.addEventListener("click", () => {
    selectCategory("all");
  });

  categoriesElement.appendChild(allButton);

  for (const category of categories) {
    const button = document.createElement("button");

    button.className = "category";
    button.textContent = category.name;
    button.dataset.category = category.id;

    button.addEventListener("click", () => {
      selectCategory(category.id);
    });

    categoriesElement.appendChild(button);
  }

  updateActiveCategory();
}

/* SELECT CATEGORY */

function selectCategory(id) {
  activeCategory = id;

  updateActiveCategory();
  renderLinks();
}

/* ACTIVE CATEGORY */

function updateActiveCategory() {
  document.querySelectorAll(".category").forEach(button => {
    button.classList.toggle(
      "active",
      button.dataset.category === activeCategory
    );
  });
}

/* CREATE LINK CARD */

function createLinkCard(link) {
  const destination = safeURL(link.url);

  if (!destination) return null;

  const card = document.createElement("a");

  card.className = "link-card";
  card.href = destination;
  card.target = "_blank";
  card.rel = "noopener noreferrer";

  // ICON
  const icon = document.createElement("div");
  icon.className = "link-icon";

  const iconURL = safeURL(link.icon);

  if (iconURL) {
    const image = document.createElement("img");

    image.src = iconURL;
    image.alt = "";
    image.loading = "lazy";

    image.addEventListener("error", () => {
      icon.innerHTML = "";

      const fallback = document.createElement("span");
      fallback.className = "icon-fallback";
      fallback.textContent = "🔗";

      icon.appendChild(fallback);
    }, { once: true });

    icon.appendChild(image);

  } else {
    const fallback = document.createElement("span");
    fallback.className = "icon-fallback";
    fallback.textContent = "🔗";

    icon.appendChild(fallback);
  }

  // CONTENT
  const content = document.createElement("div");
  content.className = "link-content";

  const name = document.createElement("div");
  name.className = "link-name";
  name.textContent = link.name;

  const url = document.createElement("div");
  url.className = "link-url";
  url.textContent = link.url;

  const description = document.createElement("div");
  description.className = "link-description";
  description.textContent = link.description;

  const type = document.createElement("span");
  type.className = "link-type";
  type.textContent = link.type;

  content.append(name, url, description, type);
  card.append(icon, content);

  return card;
}

/* RENDER LINKS */

function renderLinks() {
  linksElement.innerHTML = "";

  let filtered;

  if (activeCategory === "all") {
    filtered = links;
  } else {
    const category = categories.find(
      item => item.id === activeCategory
    );

    filtered = category
      ? links.filter(link => matchesCategory(link, category))
      : [];
  }

  let count = 0;

  for (const link of filtered) {
    const card = createLinkCard(link);

    if (!card) continue;

    linksElement.appendChild(card);
    count++;
  }

  resultsInfo.textContent =
    `${count} ${count === 1 ? "link" : "links"}`;

  if (count === 0) {
    const empty = document.createElement("div");

    empty.className = "empty";
    empty.textContent = "No links found in this category.";

    linksElement.appendChild(empty);
  }
}

/* INITIALIZE */

loadLinks();
