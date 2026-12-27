export declare function buildSeoInventory(pages: { slug: string; title: string; indexable?: boolean }[], origin: string): { url: string; title: string; intent: string; primaryKeyword: string; relatedKeywords: string[]; indexable: boolean; state: "review_pending" | "local_build_only" }[];

export declare const keywordMap: Readonly<Record<string, readonly string[]>>;
