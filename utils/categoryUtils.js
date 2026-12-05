// One place that decides how a category slug is spelled. Older records and
// hand-typed values ("coffee-tea") are folded into the canonical slug so they
// show one name and match the same filters.
const CATEGORY_ALIASES = {
  "coffee-tea": "coffee-&-tea",
  "coffee-and-tea": "coffee-&-tea",
  "coffee-teas": "coffee-&-tea",
  "coffee-&-teas": "coffee-&-tea",
  "beauty-spas": "beauty-&-spas",
  "beauty-and-spas": "beauty-&-spas",
  "health-medical": "health-&-medical",
  "hotels-casinos": "hotels-&-casinos",
  "arts-entertainment": "arts-&-entertainment",
  entertainment: "arts-&-entertainment",
  "travel-activities": "travel-&-activities",
  "event-planning-services": "event-planning-&-services",
  "publishing-books": "publishing-&-books",
  "publishing-and-books": "publishing-&-books",
  "general-merchandise": "general-merchandise-store",
  "automotive-services": "auto-services",
  "pet-services": "pets",
};

const normalizeCategorySlug = (value) => {
  const slug = String(value || "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, "-");
  return CATEGORY_ALIASES[slug] || slug;
};

const normalizeCategoryList = (list) =>
  Array.from(
    new Set(
      (Array.isArray(list) ? list : []).map(normalizeCategorySlug).filter(Boolean),
    ),
  );

// Filter values plus every legacy spelling, so unmigrated rows still match.
const expandCategoryFilter = (list) => {
  const wanted = new Set(normalizeCategoryList(list));
  for (const [alias, slug] of Object.entries(CATEGORY_ALIASES)) {
    if (wanted.has(slug)) wanted.add(alias);
  }
  return Array.from(wanted);
};

module.exports = {
  CATEGORY_ALIASES,
  normalizeCategorySlug,
  normalizeCategoryList,
  expandCategoryFilter,
};
