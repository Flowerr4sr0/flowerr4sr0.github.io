
const CONFIG = {
  dataFile: "/_projects"
};

const categoriesElement = document.getElementById("categories");
const projectsElement = document.getElementById("projects");
const resultsInfo = document.getElementById("results-info");

let categories = [];
let projects = [];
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

async function loadProjects() {
  try {
    const response = await fetch(CONFIG.dataFile, {
      cache: "no-store"
    });

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }

    const content = await response.text();

    categories = [];
    projects = [];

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

      // PROJECT
      if (record === "p" && fields.length === 5) {
        const [
          categoryIDs,
          name,
          icon,
          url,
          description
        ] = fields;

        if (!name || !url) continue;

        projects.push({
          categories: categoryIDs
            .split("|")
            .map(id => id.trim())
            .filter(Boolean),
          name,
          icon,
          url,
          description
        });
      }
    }

    renderCategories();
    renderProjects();

  } catch (error) {
    console.error("Projects loading error:", error);

    categoriesElement.innerHTML = "";
    resultsInfo.textContent = "Unable to load projects.";
    projectsElement.innerHTML = "";

    const message = document.createElement("div");
    message.className = "empty";
    message.textContent =
      "Unable to load /_projects. Check that the file exists.";

    projectsElement.appendChild(message);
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

function matchesCategory(project, category) {
  // Manual category ID matching
  if (project.categories.includes(category.id)) {
    return true;
  }

  let url;

  try {
    url = new URL(project.url);
  } catch {
    return false;
  }

  const hostname = url.hostname.toLowerCase();
  const pathname = url.pathname;

  return category.domains.some(pattern => {
    pattern = pattern.trim().toLowerCase();

    if (!pattern) return false;

    // Exact hostname matching
    if (!pattern.includes("*")) {
      return hostname === pattern;
    }

    // Wildcard matching against hostname + path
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
  renderProjects();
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

/* CREATE PROJECT CARD */

function createProjectCard(project) {
  const destination = safeURL(project.url);

  if (!destination) return null;

  const card = document.createElement("a");

  card.className = "link-card";
  card.href = destination;
  card.target = "_blank";
  card.rel = "noopener noreferrer";

  // ICON
  const icon = document.createElement("div");
  icon.className = "link-icon";

  const iconURL = safeURL(project.icon);

  if (iconURL) {
    const image = document.createElement("img");

    image.src = iconURL;
    image.alt = "";
    image.loading = "lazy";

    image.addEventListener("error", () => {
      icon.innerHTML = "";

      const fallback = document.createElement("span");
      fallback.className = "icon-fallback";
      fallback.textContent = "🚀";

      icon.appendChild(fallback);
    }, { once: true });

    icon.appendChild(image);

  } else {
    const fallback = document.createElement("span");
    fallback.className = "icon-fallback";
    fallback.textContent = "🚀";

    icon.appendChild(fallback);
  }

  // CONTENT
  const content = document.createElement("div");
  content.className = "link-content";

  const name = document.createElement("div");
  name.className = "link-name";
  name.textContent = project.name;

  const url = document.createElement("div");
  url.className = "link-url";
  url.textContent = project.url;

  const description = document.createElement("div");
  description.className = "link-description";
  description.textContent = project.description;

  content.append(name, url, description);
  card.append(icon, content);

  return card;
}

/* RENDER PROJECTS */

function renderProjects() {
  projectsElement.innerHTML = "";

  let filtered;

  if (activeCategory === "all") {
    filtered = projects;
  } else {
    const category = categories.find(
      item => item.id === activeCategory
    );

    filtered = category
      ? projects.filter(project => matchesCategory(project, category))
      : [];
  }

  let count = 0;

  for (const project of filtered) {
    const card = createProjectCard(project);

    if (!card) continue;

    projectsElement.appendChild(card);
    count++;
  }

  resultsInfo.textContent =
    `${count} ${count === 1 ? "project" : "projects"}`;

  if (count === 0) {
    const empty = document.createElement("div");

    empty.className = "empty";
    empty.textContent = "No projects found in this category.";

    projectsElement.appendChild(empty);
  }
}

/* INITIALIZE */

loadProjects();
