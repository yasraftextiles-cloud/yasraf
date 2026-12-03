import React from 'react';
import { ArrowLeft, Sparkles, Heart, ShieldCheck } from 'lucide-react';
import { BRAND_SUMMARY, ABOUT_SECTIONS } from '../data/seoContent.js';

const icons = [Sparkles, ShieldCheck, Heart];

export default function AboutPage({ onBackToHome, onExploreCollections }) {
  return (
    <div className="w-full bg-white min-h-screen text-[#1a1814] pt-24 sm:pt-28 pb-20">
      <nav aria-label="Breadcrumb" className="w-full max-w-[1440px] mx-auto px-4 sm:px-6 md:px-8 lg:px-12 py-3 border-b border-neutral-200/50 mb-10">
        <div className="flex items-center gap-2 text-[11.5px] uppercase tracking-[0.14em] text-[#8c867f]">
          <a href="/" onClick={(event) => { if (onBackToHome) { event.preventDefault(); onBackToHome(); } }}
            className="hover:text-[#1a1814] flex items-center gap-1">
            <ArrowLeft size={13} /> Back to Home
          </a>
          <span>/</span><span className="text-[#1a1814] font-medium">The Atelier Story</span>
        </div>
      </nav>

      <header className="w-full max-w-[1240px] mx-auto px-4 sm:px-6 md:px-8 lg:px-12 mb-16 text-center">
        <span className="text-[11px] uppercase tracking-[0.25em] font-medium text-[#9c9489] block mb-3">
          THE YASRAF ATELIER · PAKISTANI WOMEN'S CLOTHING
        </span>
        <h1 className="text-4xl sm:text-5xl lg:text-6xl text-[#67615c] font-light tracking-tight leading-[1.08] mb-6"
          style={{ fontFamily: 'var(--font-family-editorial)' }}>
          About YASRAF Textiles
        </h1>
        <p className="max-w-2xl mx-auto text-sm sm:text-[15px] text-[#67615c] leading-relaxed">{BRAND_SUMMARY}</p>
      </header>

      <div className="w-full bg-[#fbfaf8] py-14 sm:py-20 border-y border-neutral-200/50 mb-16">
        <div className="w-full max-w-[1240px] mx-auto px-4 sm:px-6 md:px-8 lg:px-12">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 text-left">
            {ABOUT_SECTIONS.map((section, index) => {
              const Icon = icons[index];
              return (
                <section key={section.heading} className="p-6 sm:p-8 bg-white border border-[#ebe6e0]">
                  <Icon size={24} className="text-[#c5a880] mb-4" />
                  <h2 className="text-2xl font-normal text-[#1a1814] leading-snug mb-3"
                    style={{ fontFamily: 'var(--font-family-editorial)' }}>{section.heading}</h2>
                  <p className="text-sm text-[#67615c] leading-relaxed">{section.text}</p>
                </section>
              );
            })}
          </div>
        </div>
      </div>

      <div className="text-center max-w-2xl mx-auto px-4 space-y-5">
        <h2 className="text-2xl sm:text-3xl font-normal" style={{ fontFamily: 'var(--font-family-editorial)' }}>
          Discover the YASRAF collection
        </h2>
        <a href="/collections" onClick={(event) => { if (onExploreCollections) { event.preventDefault(); onExploreCollections(); } }}
          className="inline-block text-[12px] uppercase tracking-[0.2em] font-semibold border-b-2 border-[#1a1814] pb-1">
          Explore our collections &rarr;
        </a>
        <div className="flex flex-wrap justify-center gap-4 text-sm">
          <a className="underline underline-offset-4" href="/blog">The Atelier Journal</a>
          <a className="underline underline-offset-4" href="/faq">Frequently Asked Questions</a>
          <a className="underline underline-offset-4" href="/contact">Contact YASRAF</a>
        </div>
      </div>
    </div>
  );
}
