// src/components/PdfViewer.tsx
"use client";

import { useState } from "react";

interface PdfViewerProps {
  pdfUrl: string;
  title?: string;
}

export const PdfViewer = ({ pdfUrl, title }: PdfViewerProps) => {
  const [show, setShow] = useState(false);

  const viewerTitle = title ? `${title} PDF viewer` : "PDF viewer";

  return (
    <section className="my-4" aria-label={viewerTitle}>
      {title && (
        <h3 className="mb-2 text-lg font-semibold">
          {title}
        </h3>
      )}

      <button
        type="button"
        onClick={() => setShow((current) => !current)}
        aria-expanded={show}
        aria-controls={`pdf-viewer-${encodeURIComponent(pdfUrl)}`}
        className="rounded bg-gold px-4 py-2 font-medium text-[#0a1628] transition hover:bg-dark-gold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold"
      >
        {show ? "Hide PDF" : "View PDF"}
      </button>

      {show && (
        <div
          id={`pdf-viewer-${encodeURIComponent(pdfUrl)}`}
          className="mt-4 overflow-hidden rounded-lg border border-gold/30 bg-white"
        >
          <object
            data={pdfUrl}
            type="application/pdf"
            aria-label={viewerTitle}
            className="block h-[70vh] min-h-[400px] w-full md:h-[80vh]"
          >
            <div className="flex min-h-[250px] flex-col items-center justify-center gap-3 p-6 text-center text-gray-800">
              <p className="font-semibold">
                This browser cannot display the PDF preview.
              </p>
              <p className="text-sm">
                You can still access the document using the link below.
              </p>
              <a
                href={pdfUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold text-blue-700 underline underline-offset-4"
              >
                Open {title || "PDF"} in a new tab
              </a>
            </div>
          </object>
        </div>
      )}
    </section>
  );
};
