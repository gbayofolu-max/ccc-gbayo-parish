// src/app/lessons/page.tsx
import React from 'react';
import { listLessonPdfs } from '@/lib/lessons';
import { PdfViewer } from '@/components/PdfViewer';

export const metadata = {
  title: 'Bible Lessons | CCC Gbayo Parish',
  description: 'Bible lesson PDFs from CCC Gbayo Parish.',
};

// Every PDF in public/lessons is listed here when the site is built.
export default function LessonsPage() {
  const lessons = listLessonPdfs();

  return (
    <div className="min-h-screen py-20 px-6 max-w-7xl mx-auto">
      <h1 className="font-serif text-4xl md:text-5xl text-navy text-center font-bold mb-8">
        Bible Lessons
      </h1>
      <div className="text-center text-gray-600 italic text-lg">
        Deepen your faith through our structured spiritual teachings.
        {lessons.length === 0 && (
          <p className="mt-4 not-italic text-sm">Lesson materials are currently being uploaded.</p>
        )}
      </div>

      {lessons.length > 0 && (
        <div className="mt-12 grid gap-6 sm:grid-cols-2">
          {lessons.map((lesson) => (
            <article key={lesson.file} className="border border-gold/20 rounded-2xl bg-white p-6 shadow-sm hover:shadow-xl transition-all">
              <h2 className="text-xl font-bold text-navy mb-4">{lesson.title}</h2>
              <PdfViewer pdfUrl={lesson.url} title={lesson.title} />
              <a
                href={lesson.url}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-4 inline-block px-6 py-2 bg-navy text-gold rounded-full text-sm font-bold hover:bg-navy-mid transition"
              >
                Open PDF
              </a>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
