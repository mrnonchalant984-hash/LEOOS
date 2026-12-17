import { notFound } from "next/navigation";
import { createPublicMetadata } from "@/lib/seo";
import { DOCS_ARTICLES, getDocsArticle } from "@/lib/docs-content";
import { DocsShell, DocsArticleView } from "@/components/DocsLayout";
export function generateStaticParams(){return DOCS_ARTICLES.map(article=>({slug:article.slug}));}
export async function generateMetadata({params}:{params:Promise<{slug:string}>}){const {slug}=await params;const article=getDocsArticle(slug);if(!article)return {};return createPublicMetadata({title:article.title+" | Braverton Docs",description:article.description,path:"/docs/"+slug,type:"article"});}
export default async function DocsArticlePage({params}:{params:Promise<{slug:string}>}){const {slug}=await params;const article=getDocsArticle(slug);if(!article)notFound();return <DocsShell activeSlug={slug} article={article}><DocsArticleView article={article}/></DocsShell>;}