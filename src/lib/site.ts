import type { ImageMetadata } from 'astro';
import { getCollection, type CollectionEntry } from 'astro:content';
import data from '@site/site.json';
import priceData from '@site/prices.json';

export interface Pic { file: string; alt: string }
export interface Site {
  key: string;
  domain: string;
  shortName: string;
  name: string;
  phone: string;
  facebook: string;
  heroTagline: string;
  heroServing: string;
  serving: string;
  look: {
    brand: string;
    link?: string;
    stepColor?: string;
    badge: string;
    hueDumpster: number;
    hueTruck: number;
    hueService: number;
  };
  postUrlHasCategory: boolean;
  images: { cards: Pic; slides: string[]; services: Pic[]; servicesCity: Pic[] | null };
  dumpsters: { size: number; heading: string; dimensions: string; image: Pic }[];
  trucks: { yards: number; label: string; image: Pic }[];
  waste: { field: string; heading: string; note: string; rateLabel: string; image: Pic }[] | null;
  homeTitle: string;
  homeDescription: string;
  itemsStackAt: number;
  /** Phones: city buttons in two columns, then one, instead of staying in three. */
  stackCitiesOnPhones: boolean;
}

export const site = data as Site;
/** Every phone link uses this, so it always matches the number shown. */
export const tel = `tel:+1${site.phone.replace(/\D/g, '')}`;

const files = import.meta.glob<{ default: ImageMetadata }>('@site/images/*.{jpg,png,webp}', { eager: true });
export function image(file: string): ImageMetadata {
  const hit = Object.entries(files).find(([path]) => path.endsWith(`/${file}`));
  if (!hit) throw new Error(`Image not found: src/sites/${site.key}/images/${file}`);
  return hit[1].default;
}

/**
 * Starting prices. The live prices are in the database and are filled in by worker/site.js when a page is
 * viewed; these are what `astro dev` shows and what the database was first filled with.
 */
export function price(city: string, field: string): string {
  const values = (priceData as Record<string, { values: Record<string, string> }>)[city]?.values ?? {};
  return values[field] || 'Call';
}

export async function getCities() {
  return (await getCollection('cities')).sort((a, b) => a.data.order - b.data.order);
}
export const cityUrl = (city: CollectionEntry<'cities'>) => `/service-city/${city.id}/`;

export async function getPosts() {
  return (await getCollection('posts')).sort((a, b) => a.data.order - b.data.order);
}
export const postPath = (post: CollectionEntry<'posts'>) =>
  site.postUrlHasCategory ? `${post.data.category}/${post.id}` : post.id;

export const formatDate = (date: Date) =>
  date.toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' });
