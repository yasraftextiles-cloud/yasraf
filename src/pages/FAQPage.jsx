import React from 'react';
import { getSiteFaqs } from '../data/seoContent.js';
import { useShippingConfig } from '../context/ShippingConfigContext.jsx';

export default function FAQPage() {
  const questions = getSiteFaqs(useShippingConfig());
  return (
    <div className="w-full min-h-screen bg-[#faf8f6] text-[#1a1814] pt-28 sm:pt-36 pb-20">
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
        <nav aria-label="Breadcrumb" className="mb-8 text-xs uppercase tracking-[0.15em] text-[#8c867f]">
          <a href="/" className="hover:underline">Home</a> / FAQs
        </nav>
        <header className="text-center mb-10 sm:mb-14">
          <span className="text-[11px] uppercase tracking-[0.24em] text-[#8c867f]">YASRAF Client Care</span>
          <h1 className="text-4xl sm:text-5xl font-light mt-3 mb-4" style={{ fontFamily: 'var(--font-family-editorial)' }}>
            Frequently Asked Questions
          </h1>
          <p className="text-sm leading-relaxed text-[#67615c]">Practical answers about YASRAF products, sizes, delivery, exchanges and fabric care.</p>
        </header>
        <div className="bg-white border border-[#e5dfd7] px-5 sm:px-10 divide-y divide-[#e5dfd7]">
          {questions.map(item => (
            <section key={item.question} className="py-7 sm:py-8">
              <h2 className="text-xl sm:text-2xl font-normal leading-snug mb-3" style={{ fontFamily: 'var(--font-family-editorial)' }}>
                {item.question}
              </h2>
              <p className="text-sm leading-relaxed text-[#67615c]">{item.answer}</p>
              <div className="flex flex-wrap gap-x-4 gap-y-2 mt-3 text-xs">
                {item.links.map(itemLink => (
                  <a key={itemLink.href} href={itemLink.href} className="underline underline-offset-4 text-[#6f542c] hover:text-[#1a1814]">
                    {itemLink.label} &rarr;
                  </a>
                ))}
              </div>
            </section>
          ))}
        </div>
      </div>
    </div>
  );
}
