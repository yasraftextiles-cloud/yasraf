import React, { useEffect, useState } from 'react';
import { X, Ruler } from 'lucide-react';

export default function SizeGuideModal({ isOpen, onClose, slug, sizes = ['S', 'M', 'L'] }) {
  const [activeTab, setActiveTab] = useState('women-shirts');
  const [unit, setUnit] = useState('inches'); // 'inches' | 'cm'

  useEffect(() => {
    if (!isOpen) return;
    const close = event => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', close);
    return () => document.removeEventListener('keydown', close);
  }, [isOpen, onClose]);

  const listed = row => sizes.some(size => String(size).toUpperCase() === row.size);
  if (!isOpen) return null;

  const guide = productGuides.get(slug);
  if (guide) {
    return <ProductGuide guide={guide} onClose={onClose} unit={unit} setUnit={setUnit} />;
  }

  const dataWomenShirts = [
    { size: 'XS', chest: { in: '36', cm: '91' }, waist: { in: '33', cm: '84' }, shoulder: { in: '14.0', cm: '35.5' }, length: { in: '40', cm: '101' }, sleeve: { in: '21.5', cm: '54.5' } },
    { size: 'S', chest: { in: '38', cm: '96.5' }, waist: { in: '35', cm: '89' }, shoulder: { in: '14.5', cm: '37' }, length: { in: '41', cm: '104' }, sleeve: { in: '22.0', cm: '56' } },
    { size: 'M', chest: { in: '41', cm: '104' }, waist: { in: '38', cm: '96.5' }, shoulder: { in: '15.0', cm: '38' }, length: { in: '42', cm: '106.5' }, sleeve: { in: '22.5', cm: '57' } },
    { size: 'L', chest: { in: '44', cm: '112' }, waist: { in: '41', cm: '104' }, shoulder: { in: '15.5', cm: '39.5' }, length: { in: '43', cm: '109' }, sleeve: { in: '23.0', cm: '58.5' } },
    { size: 'XL', chest: { in: '47', cm: '119.5' }, waist: { in: '44', cm: '112' }, shoulder: { in: '16.0', cm: '40.5' }, length: { in: '44', cm: '112' }, sleeve: { in: '23.5', cm: '59.5' } }
  ];

  const dataWomenPants = [
    { size: 'XS', waist: { in: '26-28', cm: '66-71' }, hip: { in: '38', cm: '96.5' }, length: { in: '37', cm: '94' }, thigh: { in: '23', cm: '58.5' } },
    { size: 'S', waist: { in: '28-30', cm: '71-76' }, hip: { in: '40', cm: '101.5' }, length: { in: '38', cm: '96.5' }, thigh: { in: '24', cm: '61' } },
    { size: 'M', waist: { in: '30-33', cm: '76-84' }, hip: { in: '43', cm: '109' }, length: { in: '39', cm: '99' }, thigh: { in: '25.5', cm: '65' } },
    { size: 'L', waist: { in: '34-37', cm: '86-94' }, hip: { in: '46', cm: '117' }, length: { in: '40', cm: '101.5' }, thigh: { in: '27', cm: '68.5' } },
    { size: 'XL', waist: { in: '38-41', cm: '96-104' }, hip: { in: '49', cm: '124.5' }, length: { in: '41', cm: '104' }, thigh: { in: '28.5', cm: '72.5' } }
  ];

  return (
    <div className="modal-overlay" style={{ animation: "none", backdropFilter: "none", WebkitBackdropFilter: "none" }} onClick={onClose}>
      <div 
        style={{
          width: '100%',
          maxWidth: '720px',
          backgroundColor: '#ffffff',
          boxShadow: 'var(--shadow-lg)',
          position: 'relative',
          padding: '2.2rem clamp(0.75rem, 4vw, 2rem)',
          maxHeight: '90vh',
          overflowY: 'auto'
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <button
          aria-label="Close size guide" onClick={onClose}
          style={{
            position: 'absolute',
            top: '1.2rem',
            right: '1.2rem',
            padding: '0.4rem',
            borderRadius: '50%',
            backgroundColor: '#f5f0ea',
            cursor: 'pointer'
          }}
        >
          <X size={18} />
        </button>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', color: '#c5a880', marginBottom: '0.3rem' }}>
          <Ruler size={18} />
          <span style={{ fontSize: '0.72rem', fontWeight: 700, letterSpacing: '0.15em', textTransform: 'uppercase' }}>
            Women's Size Guide
          </span>
        </div>

        <h3 style={{ fontFamily: 'var(--font-serif)', fontSize: '1.6rem', color: '#141414', marginBottom: '1.2rem' }}>
          Find Your Perfect Fit
        </h3>

        <p className="mb-4 text-xs leading-5 text-neutral-600">
          Compare with a well-fitting outfit. For chest circumference, measure across the shirt just below the sleeves and double the width. Fit varies by cut.
        </p>
        {/* Tab & Unit Selector */}
        <div style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '1rem',
          marginBottom: '1.5rem',
          borderBottom: '1px solid #ede8de',
          paddingBottom: '0.8rem'
        }}>
          <div style={{ display: 'flex', gap: '0.5rem' }}>
            <button
              onClick={() => setActiveTab('women-shirts')}
              style={{
                padding: '0.4rem 0.8rem',
                fontSize: '0.78rem',
                fontWeight: activeTab === 'women-shirts' ? 700 : 500,
                backgroundColor: activeTab === 'women-shirts' ? '#121212' : '#f5f0ea',
                color: activeTab === 'women-shirts' ? '#ffffff' : '#121212',
                cursor: 'pointer'
              }}
            >
              Shirts / Kurtas
            </button>
            <button
              onClick={() => setActiveTab('women-pants')}
              style={{
                padding: '0.4rem 0.8rem',
                fontSize: '0.78rem',
                fontWeight: activeTab === 'women-pants' ? 700 : 500,
                backgroundColor: activeTab === 'women-pants' ? '#121212' : '#f5f0ea',
                color: activeTab === 'women-pants' ? '#ffffff' : '#121212',
                cursor: 'pointer'
              }}
            >
              Trousers & Cigarette Pants
            </button>
          </div>

          {/* Unit Toggle */}
          <div style={{ display: 'flex', border: '1px solid #ddd', borderRadius: '4px', overflow: 'hidden' }}>
            <button
              onClick={() => setUnit('inches')}
              style={{
                padding: '0.3rem 0.7rem',
                fontSize: '0.72rem',
                fontWeight: 700,
                backgroundColor: unit === 'inches' ? '#c5a880' : '#fff',
                color: unit === 'inches' ? '#121212' : '#666',
                cursor: 'pointer'
              }}
            >
              Inches
            </button>
            <button
              onClick={() => setUnit('cm')}
              style={{
                padding: '0.3rem 0.7rem',
                fontSize: '0.72rem',
                fontWeight: 700,
                backgroundColor: unit === 'cm' ? '#c5a880' : '#fff',
                color: unit === 'cm' ? '#121212' : '#666',
                cursor: 'pointer'
              }}
            >
              CM
            </button>
          </div>
        </div>

        {/* Measurement Table */}
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.82rem', textAlign: 'left' }}>
            <thead>
              <tr style={{ backgroundColor: '#f9f7f2', borderBottom: '2px solid #ede8de' }}>
                <th style={{ padding: '0.75rem 1rem', fontWeight: 700, color: '#141414' }}>Size</th>
                {activeTab === 'women-shirts' && (
                  <>
                    <th style={{ padding: '0.75rem 1rem', fontWeight: 700 }}>Chest</th>
                    <th style={{ padding: '0.75rem 1rem', fontWeight: 700 }}>Waist</th>
                    <th style={{ padding: '0.75rem 1rem', fontWeight: 700 }}>Shoulder</th>
                    <th style={{ padding: '0.75rem 1rem', fontWeight: 700 }}>Length</th>
                    <th style={{ padding: '0.75rem 1rem', fontWeight: 700 }}>Sleeve</th>
                  </>
                )}
                {activeTab === 'women-pants' && (
                  <>
                    <th style={{ padding: '0.75rem 1rem', fontWeight: 700 }}>Waist (Elastic)</th>
                    <th style={{ padding: '0.75rem 1rem', fontWeight: 700 }}>Hip</th>
                    <th style={{ padding: '0.75rem 1rem', fontWeight: 700 }}>Length</th>
                    <th style={{ padding: '0.75rem 1rem', fontWeight: 700 }}>Thigh</th>
                  </>
                )}
              </tr>
            </thead>
            <tbody>
              {activeTab === 'women-shirts' && dataWomenShirts.filter(listed).map((row, i) => (
                <tr key={i} style={{ borderBottom: '1px solid #f2eee8', backgroundColor: i % 2 === 0 ? '#fff' : '#fcfbf9' }}>
                  <td style={{ padding: '0.7rem 1rem', fontWeight: 700 }}>{row.size}</td>
                  <td style={{ padding: '0.7rem 1rem' }}>{unit === 'inches' ? `${row.chest.in}"` : `${row.chest.cm} cm`}</td>
                  <td style={{ padding: '0.7rem 1rem' }}>{unit === 'inches' ? `${row.waist.in}"` : `${row.waist.cm} cm`}</td>
                  <td style={{ padding: '0.7rem 1rem' }}>{unit === 'inches' ? `${row.shoulder.in}"` : `${row.shoulder.cm} cm`}</td>
                  <td style={{ padding: '0.7rem 1rem' }}>{unit === 'inches' ? `${row.length.in}"` : `${row.length.cm} cm`}</td>
                  <td style={{ padding: '0.7rem 1rem' }}>{unit === 'inches' ? `${row.sleeve.in}"` : `${row.sleeve.cm} cm`}</td>
                </tr>
              ))}

              {activeTab === 'women-pants' && dataWomenPants.filter(listed).map((row, i) => (
                <tr key={i} style={{ borderBottom: '1px solid #f2eee8', backgroundColor: i % 2 === 0 ? '#fff' : '#fcfbf9' }}>
                  <td style={{ padding: '0.7rem 1rem', fontWeight: 700 }}>{row.size}</td>
                  <td style={{ padding: '0.7rem 1rem' }}>{unit === 'inches' ? `${row.waist.in}"` : `${row.waist.cm} cm`}</td>
                  <td style={{ padding: '0.7rem 1rem' }}>{unit === 'inches' ? `${row.hip.in}"` : `${row.hip.cm} cm`}</td>
                  <td style={{ padding: '0.7rem 1rem' }}>{unit === 'inches' ? `${row.length.in}"` : `${row.length.cm} cm`}</td>
                  <td style={{ padding: '0.7rem 1rem' }}>{unit === 'inches' ? `${row.thigh.in}"` : `${row.thigh.cm} cm`}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

const zarvellaMeasurements = {
  Shirt: [
    ['Length', 47, 47, 47],
    ['Chest', 19, 20, 22],
    ['Hip', 20, 21, 22],
    ['Flare', 22, 23, 23.5],
    ['Sleeve length', 21.5, 21.5, 22],
    ['Sleeve width', 7.5, 7.5, 8],
  ],
  Trouser: [
    ['Length', 41, 39, 41],
    ['Poncha', 8, 8, 9],
  ],
};

const productGuides = new Map([
  ['ivory-roselle-3-piece-embroidered-suit', {
    name: 'Ivory Roselle Embroidered Suit',
    measurements: {
      Kameez: [
        ['Chest', 19, 20.5, 23],
        ['Hip', 25, 25.5, 27],
        ['Flare', 28, 29, 29],
        ['Kameez length', 38, 39, 39],
        ['Sleeve length', 23, 23, 24],
        ['Sleeve width', 9, 9, 9],
      ],
      Trouser: [
        ['Trouser length', 38.5, 39.5, 40],
        ['Bottom opening (Poncha)', 19, 19, 19],
      ],
    },
  }],
  ['zarvella-noir', { name: 'Zarvella Noir', measurements: zarvellaMeasurements }],
  ['emerald-noor-embroidered-3-piece', {
    name: 'Emerald Noor',
    measurements: {
      Kameez: [
        ['Length', 49, 50, 50],
        ['Chest', 19, 21.5, 23.5],
        ['Hip', 20, 22.5, 24],
        ['Flare', 22, 23.5, 24],
        ['Sleeve length', 22, 23, 22.5],
        ['Sleeve width', 9, 9, 9],
      ],
      Trouser: [
        ['Length', 40, 41, 41],
        ['Poncha', 12, 9, 10],
      ],
    },
  }],
]);

function ProductGuide({ guide, onClose, unit, setUnit }) {
  return (
    <div className="modal-overlay" style={{ animation: "none", backdropFilter: "none", WebkitBackdropFilter: "none" }} onClick={onClose}>
      <section role="dialog" aria-modal="true" aria-labelledby="product-size-guide"
        className="relative w-full max-w-xl max-h-[90dvh] overflow-y-auto rounded-2xl bg-white p-4 sm:p-7 text-[#322027]"
        onClick={e => e.stopPropagation()}>
        <button type="button" autoFocus aria-label="Close size guide" onClick={onClose}
          className="absolute top-3 right-3 p-3 rounded-full bg-[#fbf0f3] cursor-pointer"><X size={17}/></button>
        <p className="text-xs uppercase tracking-widest text-[#93183c]">{guide.name}</p>
        <h2 id="product-size-guide" className="text-3xl mt-1 mb-3">Size Guide</h2>
        <div className="flex items-center justify-between gap-2 mb-4 flex-wrap text-xs">
          <span>All measurements in {unit}</span>
          <div className="rounded-full bg-[#fbf0f3] p-1">
            {['inches', 'cm'].map(value => (
              <button key={value} type="button" aria-pressed={unit === value} onClick={() => setUnit(value)}
                className="rounded-full px-3 py-2 cursor-pointer aria-pressed:bg-[#93183c] aria-pressed:text-white">
                {value === 'inches' ? 'Inches' : 'cm'}
              </button>
            ))}
          </div>
        </div>
        <table className="w-full table-fixed text-center text-xs sm:text-sm tabular-nums">
          <thead className="text-[#93183c]">
            <tr><th scope="col" className="text-left w-[40%] py-2 pl-1">Measurement</th>
              {['Small','Medium','Large'].map(size => <th scope="col" key={size}>{size}</th>)}</tr>
          </thead>
          {Object.entries(guide.measurements).map(([group, rows]) => (
            <tbody key={group}>
              <tr><th scope="rowgroup" colSpan={4} className="bg-[#fbe8ee] text-[#93183c] text-left p-2">{group}</th></tr>
              {rows.map(([label, ...values]) => (
                <tr key={label} className="border-b border-[#f5e6eb]">
                  <th scope="row" className="text-left py-2.5 pl-1 font-medium">{label}</th>
                  {values.map((v,i) => <td key={i}>{unit === 'inches' ? v : +(v * 2.54).toFixed(1)}</td>)}
                </tr>
              ))}
            </tbody>
          ))}
        </table>
      </section>
    </div>
  );
}
