import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';

// Only the site being built is loaded (see astro.config.mjs).
const base = `./src/sites/${process.env.SITE}`;

const cities = defineCollection({
  loader: glob({ base: `${base}/cities`, pattern: '*.md' }),
  schema: z.object({
    label: z.string(), // button text on the home page and in the blog sidebar
    order: z.number(),
    heroCity: z.string(),
    serving: z.string(),
    seoTitle: z.string(),
    description: z.string(),
  }),
});

const posts = defineCollection({
  loader: glob({ base: `${base}/posts`, pattern: '*.md' }),
  schema: z.object({
    title: z.string(),
    date: z.coerce.date(),
    order: z.number(), // position on the blog page
    category: z.string(),
    categoryName: z.string(),
    seoTitle: z.string(),
    description: z.string(),
    excerpt: z.string(),
  }),
});

const home = defineCollection({
  loader: glob({ base, pattern: 'home.md' }),
  schema: z.object({ title: z.string() }),
});

export const collections = { cities, posts, home };
