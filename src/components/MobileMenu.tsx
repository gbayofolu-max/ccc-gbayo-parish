'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { XMarkIcon, Bars3Icon } from '@heroicons/react/24/outline';

const navLinks = [
  { name: 'Home', href: '/' },
  { name: 'Live', href: '/live' },
  { name: 'History', href: '/history' },
  { name: 'Events', href: '/events' },
  { name: 'Announcements', href: '/announcements' },
  { name: 'Mother Celestial', href: '/mother-celestial' },
  { name: 'Sermons', href: '/mother-celestial/sermons' },
  { name: 'Lessons', href: '/lessons' },
  { name: 'Prayer Request', href: '/prayer-request' },
  { name: 'Contact Us', href: '/contact' },
  { name: 'Prayer Ministry', href: '/prayer-team' },
  { name: 'Preacher Studio', href: '/preacher' },
  { name: 'Admin', href: '/admin' },
];

export default function MobileMenu() {
  const [isOpen, setIsOpen] = useState(false);

  useEffect(() => {
    if (!isOpen) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [isOpen]);

  return (
    <>
      {/* Hamburger */}
      <button
        className="mobile-menu-hamburger lg:hidden p-2 rounded-full bg-gold/20 text-gold hover:bg-gold hover:text-navy transition-all active:scale-90 focus:outline-none shadow-sm border border-gold/30"
        onClick={() => setIsOpen(true)}
        aria-label="Open navigation menu"
      >
        <Bars3Icon className="h-7 w-7" />
      </button>

      {/* Overlay */}
      {isOpen && (
        <div
          className="mobile-menu-overlay lg:hidden fixed inset-0 z-[60] bg-navy/80 backdrop-blur-sm"
          onClick={() => setIsOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        id="mobile-navigation-sidebar"
        className={`mobile-menu-sidebar lg:hidden fixed top-0 right-0 z-[70] flex h-dvh max-h-dvh w-72 max-w-[85vw] flex-col overflow-hidden bg-white shadow-2xl transform transition-transform duration-300 ease-in-out ${
          isOpen ? 'translate-x-0' : 'translate-x-full'
        }`}
      >
        <div className="flex shrink-0 items-center justify-between p-5 border-b border-gold/20 bg-gradient-to-r from-navy to-navy-mid">
          <div>
            <h2 className="text-xl font-serif font-bold text-gold">CCC GBAYO</h2>
            <span className="text-white/70 text-xs italic">Digital Sanctuary</span>
          </div>
          <button
            onClick={() => setIsOpen(false)}
            className="p-2 rounded-full text-white hover:bg-white/20 transition-colors"
          >
            <XMarkIcon className="h-6 w-6" />
          </button>
        </div>

        <nav
          aria-label="Mobile navigation"
          className="min-h-0 flex-1 overflow-y-auto overscroll-contain touch-pan-y px-3 pt-2 pb-4 space-y-1"
          style={{ WebkitOverflowScrolling: 'touch' }}
        >
          {navLinks.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              onClick={() => setIsOpen(false)}
              className="flex items-center gap-2 px-4 py-3 text-navy hover:bg-gold/20 hover:text-navy font-serif font-medium rounded-xl transition-all text-lg border-b border-gray-50"
            >
              {link.href === '/live' && (
                <span className="h-2 w-2 rounded-full bg-red-500 animate-pulse" />
              )}
              {link.name}
            </Link>
          ))}
        </nav>

        <div className="shrink-0 border-t border-gray-100 bg-white px-6 py-4 text-center">
          <p className="text-[10px] text-gray-400 uppercase tracking-widest">
            © {new Date().getFullYear()} CCC Gbayo Parish
          </p>
        </div>
      </aside>
    </>
  );
}