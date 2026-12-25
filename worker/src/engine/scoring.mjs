// Deterministic 0-100 AI Search / GEO scoring engine (zero dependencies).

export const PILLAR_MAX = {
  aiCrawlers: 25,
  llmsManifest: 25,
  structuredData: 20,
  contentCitability: 15,
  technicalHygiene: 15,
};

function clamp(value, min, max) {
  const n = Math.round(Number.isFinite(value) ? value : 0);
  return Math.max(min, Math.min(max, n));
}

export function computeGrade(score) {
  if (score >= 95) return "A+";
  if (score >= 90) return "A";
  if (score >= 85) return "B+";
  if (score >= 80) return "B";
  if (score >= 70) return "C+";
  if (score >= 60) return "C";
  if (score >= 50) return "D";
  return "F";
}

const SEVERITY_ORDER = { critical: 0, high: 1, medium: 2, low: 3 };

/**
 * Score normalized scan signals strictly summing to 100.
 */
export function scoreScan({ bots, checks, htmlInfo, llmsInfo, robotsInfo }) {
  const issues = [];

  // 1. AI Crawlers Access (max 25)
  let aiCrawlersRaw = 0;
  if (checks.hasRobotsTxt) {
    aiCrawlersRaw += 4;
  } else {
    issues.push({
      severity: "high",
      code: "MISSING_ROBOTS_TXT",
      title: "No robots.txt found",
      impact: "AI search crawlers lack explicit indexing guidance for your domain.",
      fix: "Publish a /robots.txt file explicitly allowing GPTBot, OAI-SearchBot, ClaudeBot, PerplexityBot, Google-Extended, Applebot-Extended, and CCBot.",
    });
  }

  const botNames = Object.keys(bots);
  const blockedBots = [];
  const unspecifiedBots = [];
  for (const bot of botNames) {
    const status = bots[bot];
    if (status === "allowed") {
      aiCrawlersRaw += 3;
    } else if (status === "unspecified") {
      aiCrawlersRaw += 1.5;
      unspecifiedBots.push(bot);
    } else {
      blockedBots.push(bot);
    }
  }
  const aiCrawlersScore = clamp(aiCrawlersRaw, 0, PILLAR_MAX.aiCrawlers);

  if (blockedBots.length > 0) {
    const criticalBlocked = blockedBots.some((b) =>
      ["GPTBot", "OAI-SearchBot", "ClaudeBot", "PerplexityBot"].includes(b)
    );
    issues.push({
      severity: criticalBlocked ? "critical" : "high",
      code: "AI_BOTS_BLOCKED",
      title: `Blocked AI crawlers: ${blockedBots.join(", ")}`,
      impact: "Major AI answer engines cannot index or cite your content.",
      fix: `Update /robots.txt to add explicit "Allow: /" blocks for: ${blockedBots.join(", ")}.`,
    });
  } else if (checks.hasRobotsTxt && unspecifiedBots.length > 0) {
    issues.push({
      severity: "low",
      code: "AI_BOTS_UNSPECIFIED",
      title: `AI crawlers not explicitly declared (${unspecifiedBots.length}/${botNames.length})`,
      impact: "Explicit Allow rules signal clear GEO intent to AI search engines.",
      fix: "Copy the generated robots.txt AI crawler snippet into your /robots.txt file.",
    });
  }

  // 2. llms.txt Manifest (max 25)
  let llmsRaw = 0;
  if (checks.hasLlmsTxt) {
    llmsRaw += 10;
    if (llmsInfo.hasH1) llmsRaw += 3;
    if (llmsInfo.hasBlockquote) llmsRaw += 2;
    if (llmsInfo.linkCount > 0) llmsRaw += 3;
    if (!llmsInfo.hasH1 || !llmsInfo.hasBlockquote || llmsInfo.linkCount === 0) {
      issues.push({
        severity: "medium",
        code: "LLMS_TXT_INCOMPLETE",
        title: "llms.txt is missing recommended llmstxt.org structure",
        impact: "LLMs parse structured H1 + blockquote summary + markdown links far more reliably.",
        fix: "Include an H1 title, a '>' summary blockquote, and categorized Markdown links in /llms.txt.",
      });
    }
  } else {
    issues.push({
      severity: "critical",
      code: "MISSING_LLMS_TXT",
      title: "Missing /llms.txt manifest",
      impact: "AI assistants have no curated machine-readable map of your best pages and docs.",
      fix: "Deploy the generated /llms.txt at your domain root or use CiteReady Hosted Auto-Sync CDN.",
    });
  }

  if (checks.hasLlmsFullTxt) {
    llmsRaw += 4;
    if (llmsInfo.fullLength >= 500) llmsRaw += 3;
  } else {
    issues.push({
      severity: "medium",
      code: "MISSING_LLMS_FULL_TXT",
      title: "Missing /llms-full.txt deep digest",
      impact: "RAG and research agents benefit from a single comprehensive Markdown context file.",
      fix: "Publish the generated /llms-full.txt file at your domain root.",
    });
  }
  const llmsScore = clamp(llmsRaw, 0, PILLAR_MAX.llmsManifest);

  // 3. Structured Data (max 20)
  let structRaw = 0;
  const types = checks.jsonLdTypes || [];
  if (types.length > 0) {
    structRaw += 8;
    if (types.length >= 2) structRaw += 4;
    const highValueTypes = [
      "Organization",
      "WebSite",
      "SoftwareApplication",
      "Article",
      "Product",
      "FAQPage",
      "LocalBusiness",
      "Corporation",
    ];
    if (types.some((t) => highValueTypes.includes(t))) structRaw += 2;
  } else {
    issues.push({
      severity: "high",
      code: "MISSING_JSON_LD",
      title: "No valid Schema.org JSON-LD detected",
      impact: "Entity recognition and factual grounding in AI answers are significantly weaker.",
      fix: "Embed the generated Organization + WebSite JSON-LD script in your <head>.",
    });
  }
  if (htmlInfo.jsonLdInvalidCount > 0) {
    issues.push({
      severity: "medium",
      code: "INVALID_JSON_LD",
      title: `${htmlInfo.jsonLdInvalidCount} malformed JSON-LD block(s) found`,
      impact: "Syntax errors cause crawlers to discard your structured data.",
      fix: "Validate every <script type='application/ld+json'> block as strict JSON.",
    });
  }
  if (checks.hasOpenGraph) {
    structRaw += 4;
    if (htmlInfo.ogUrl || htmlInfo.ogType || htmlInfo.ogImage) structRaw += 2;
  } else {
    issues.push({
      severity: "medium",
      code: "MISSING_OPEN_GRAPH",
      title: "Incomplete OpenGraph metadata",
      impact: "Link previews and entity summaries inside AI citations may lack context.",
      fix: "Add og:title, og:description, og:url, and og:type meta tags.",
    });
  }
  const structuredScore = clamp(structRaw, 0, PILLAR_MAX.structuredData);

  // 4. Content Citability (max 15)
  let contentRaw = 0;
  if (checks.title && checks.title.length >= 10 && checks.title.length <= 100) {
    contentRaw += 3;
  } else if (checks.title) {
    contentRaw += 1;
    issues.push({
      severity: "low",
      code: "TITLE_LENGTH",
      title: "Page <title> length is suboptimal",
      impact: "Clear 10-80 character titles improve citation attribution quality.",
      fix: "Rewrite <title> to clearly state brand and core value proposition.",
    });
  } else {
    issues.push({
      severity: "high",
      code: "MISSING_TITLE",
      title: "Missing HTML <title> tag",
      impact: "AI engines lack a primary page label when citing your URL.",
      fix: "Add a descriptive <title> tag inside <head>.",
    });
  }

  if (checks.description && checks.description.length >= 40) {
    contentRaw += 3;
  } else if (checks.description) {
    contentRaw += 1;
    issues.push({
      severity: "low",
      code: "SHORT_DESCRIPTION",
      title: "Meta description is too brief",
      impact: "Short descriptions give answer engines less factual summary text.",
      fix: "Expand <meta name='description'> to 80-160 clear, factual characters.",
    });
  } else {
    issues.push({
      severity: "medium",
      code: "MISSING_DESCRIPTION",
      title: "Missing meta description",
      impact: "Reduces summary accuracy in search snippets and AI citations.",
      fix: "Add a concise <meta name='description'> summarizing the page.",
    });
  }

  if (checks.h1Count === 1) {
    contentRaw += 3;
  } else if (checks.h1Count === 0) {
    issues.push({
      severity: "medium",
      code: "MISSING_H1",
      title: "No H1 heading found",
      impact: "Clear primary headings help chunking and semantic extraction.",
      fix: "Add exactly one descriptive <h1> heading per page.",
    });
  } else {
    contentRaw += 1;
    issues.push({
      severity: "low",
      code: "MULTIPLE_H1",
      title: `Multiple H1 headings detected (${checks.h1Count})`,
      impact: "Multiple H1 tags can dilute topical hierarchy.",
      fix: "Keep a single primary <h1> and demote secondary headings to <h2>.",
    });
  }

  if (htmlInfo.subHeadingCount >= 2) {
    contentRaw += 2;
  } else {
    issues.push({
      severity: "low",
      code: "WEAK_HEADING_HIERARCHY",
      title: "Limited H2/H3 heading structure",
      impact: "Structured subsections make passages easier for RAG systems to cite verbatim.",
      fix: "Organize key claims and FAQs under clear <h2> and <h3> headings.",
    });
  }

  if (checks.wordCount >= 400) {
    contentRaw += 4;
  } else if (checks.wordCount >= 200) {
    contentRaw += 3;
  } else if (checks.wordCount >= 80) {
    contentRaw += 2;
  } else if (checks.wordCount > 0) {
    contentRaw += 1;
    issues.push({
      severity: "medium",
      code: "THIN_CONTENT",
      title: `Thin visible text (${checks.wordCount} words)`,
      impact: "Client-side rendered or sparse pages are hard for AI crawlers to extract facts from.",
      fix: "Render substantive static/SSR prose (>= 400 words) in the initial HTML response.",
    });
  } else {
    issues.push({
      severity: "high",
      code: "EMPTY_CONTENT",
      title: "No visible text extracted from initial HTML",
      impact: "Most AI crawlers do not execute heavy JavaScript SPAs.",
      fix: "Enable SSR/SSG so primary content is present in raw HTML.",
    });
  }
  const contentScore = clamp(contentRaw, 0, PILLAR_MAX.contentCitability);

  // 5. Technical Hygiene (max 15)
  let techRaw = 0;
  if (checks.https) {
    techRaw += 4;
  } else {
    issues.push({
      severity: "high",
      code: "NO_HTTPS",
      title: "Site is not served over HTTPS",
      impact: "Insecure origins hurt trust signals across search and AI agents.",
      fix: "Serve the site over HTTPS with an automatic HTTP->HTTPS redirect.",
    });
  }
  if (checks.statusCode >= 200 && checks.statusCode < 300) {
    techRaw += 3;
  } else {
    issues.push({
      severity: "critical",
      code: "BAD_STATUS_CODE",
      title: `Homepage returned HTTP ${checks.statusCode}`,
      impact: "Non-200 responses prevent crawlers from indexing your page.",
      fix: "Ensure your homepage returns HTTP 200 OK to CiteReadyBot and AI crawlers.",
    });
  }
  if (checks.responseMs <= 1200) {
    techRaw += 2;
  } else if (checks.responseMs <= 3000) {
    techRaw += 1;
  } else {
    issues.push({
      severity: "low",
      code: "SLOW_TTFB",
      title: `Slow response time (${checks.responseMs} ms)`,
      impact: "Slow servers cause aggressive AI crawler timeouts and partial indexing.",
      fix: "Cache HTML at the edge (CDN) to keep response times under 1200 ms.",
    });
  }
  if (checks.hasCanonical) {
    techRaw += 3;
  } else {
    issues.push({
      severity: "medium",
      code: "MISSING_CANONICAL",
      title: "Missing canonical <link> tag",
      impact: "Without canonical URLs, citations can split across duplicate query variants.",
      fix: "Add <link rel='canonical' href='https://yourdomain.com/'> to your <head>.",
    });
  }
  if (checks.hasSitemap) {
    techRaw += 3;
  } else {
    issues.push({
      severity: "medium",
      code: "MISSING_SITEMAP",
      title: "Missing or invalid /sitemap.xml",
      impact: "Crawlers rely on sitemaps to discover all important pages efficiently.",
      fix: "Publish a valid /sitemap.xml and reference it inside /robots.txt.",
    });
  }
  const techScore = clamp(techRaw, 0, PILLAR_MAX.technicalHygiene);

  const breakdown = {
    aiCrawlers: { score: aiCrawlersScore, max: PILLAR_MAX.aiCrawlers, label: "AI Crawlers Access" },
    llmsManifest: { score: llmsScore, max: PILLAR_MAX.llmsManifest, label: "llms.txt Manifest" },
    structuredData: { score: structuredScore, max: PILLAR_MAX.structuredData, label: "Structured Data" },
    contentCitability: { score: contentScore, max: PILLAR_MAX.contentCitability, label: "Content Citability" },
    technicalHygiene: { score: techScore, max: PILLAR_MAX.technicalHygiene, label: "Technical Hygiene" },
  };

  const totalScore = clamp(
    aiCrawlersScore + llmsScore + structuredScore + contentScore + techScore,
    0,
    100
  );
  const grade = computeGrade(totalScore);

  issues.sort((a, b) => (SEVERITY_ORDER[a.severity] ?? 9) - (SEVERITY_ORDER[b.severity] ?? 9));

  return { score: totalScore, grade, breakdown, issues };
}
