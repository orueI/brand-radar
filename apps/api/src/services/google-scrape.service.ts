/**
 * Google SERP service — fetches organic search results via RapidAPI.
 */

import { serpLogger } from "./logger";

export interface SerpOrganicResult {
  position: number;
  url: string;
  domain: string;
  title: string;
  snippet: string;
}

interface GeoCoords {
  lat: string;
  lng: string;
}

const GEO_MAP: Record<string, GeoCoords> = {
  nl: { lat: "52.3676", lng: "4.9041" },
};

const RAPIDAPI_KEY = process.env.RAPIDAPI_KEY || "";
const RAPIDAPI_HOST = "google-scrape.p.rapidapi.com";

export async function searchGoogle(
  query: string,
  geo: string
): Promise<SerpOrganicResult[]> {
  const coords = GEO_MAP[geo] || GEO_MAP.nl;

  const url = new URL("https://google-scrape.p.rapidapi.com/v3/search");
  url.searchParams.set("query", query);
  url.searchParams.set("page", "1");
  url.searchParams.set("from_lat", coords.lat);
  url.searchParams.set("from_lng", coords.lng);

  serpLogger.info({ query, geo }, "Fetching SERP results");

  const response = await fetch(url.toString(), {
    method: "GET",
    headers: {
      "x-rapidapi-key": RAPIDAPI_KEY,
      "x-rapidapi-host": RAPIDAPI_HOST,
    },
  });

  if (!response.ok) {
    serpLogger.error(
      { status: response.status, query },
      "SERP API request failed"
    );
    throw new Error(`SERP API error: ${response.status}`);
  }

  const data = await response.json();
  return parseOrganicResults(data);
}

function parseOrganicResults(responseData: any): SerpOrganicResult[] {
  const items =
    responseData?.organic_results ||
    responseData?.organic ||
    responseData?.results ||
    [];

  const results: SerpOrganicResult[] = [];

  for (let i = 0; i < Math.min(items.length, 10); i++) {
    const item = items[i];
    const itemUrl = item.url || item.link;
    if (!itemUrl) continue;

    let domain: string;
    try {
      domain = new URL(itemUrl).hostname.replace(/^www\./, "");
    } catch {
      continue;
    }

    results.push({
      position: item.position ?? i + 1,
      url: itemUrl,
      domain,
      title: item.title || "",
      snippet: item.description || item.snippet || "",
    });
  }

  return results;
}
