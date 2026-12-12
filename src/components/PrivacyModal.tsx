import React from 'react';
import { ModalDialog } from './ModalDialog';

interface PrivacyModalProps {
  open: boolean;
  onClose: () => void;
}

export const PrivacyModal: React.FC<PrivacyModalProps> = ({ open, onClose }) => {
  return (
    <ModalDialog
      open={open}
      title="Privacy & Data Notice"
      subtitle="How LoopLine stores and processes your data"
      onClose={onClose}
    >
      <div className="privacy-notice">
        <p>
          LoopLine is designed as an offline-first application that runs entirely in your browser.
          Your patterns, projects, and progress stay on your device.
        </p>

        <section className="privacy-section">
          <h3>Stored Locally on Your Device</h3>
          <ul>
            <li>
              <strong>Projects &amp; Pattern Library (IndexedDB):</strong> Crochet projects,
              rounds, parts, supplies, reading positions, and uploaded files (PDF, EPUB, text, or
              images) are saved locally in your browser&rsquo;s <code>loopline-crochet-db</code>{' '}
              database.
            </li>
            <li>
              <strong>App Preferences (localStorage):</strong> Your color theme, Focus Mode
              dimming preference, and Screen Wake Lock setting are saved locally in your browser.
            </li>
            <li>
              <strong>Offline App Cache:</strong> A local service worker caches the application
              shell and static assets so LoopLine works without an internet connection.
            </li>
          </ul>
        </section>

        <section className="privacy-section">
          <h3>Browser-Only Processing</h3>
          <p>
            PDF rendering, EPUB extraction, pattern parsing, and HTML sanitization happen locally
            inside your browser. Uploaded files are never sent to any server.
          </p>
        </section>

        <section className="privacy-section">
          <h3>No Tracking, Accounts, or External APIs</h3>
          <p>
            LoopLine has no user accounts, no backend database or API calls, no analytics or
            advertising scripts, and sets no tracking cookies. Static files are served directly from
            the site host. If an EPUB file you import contains external links, opening them navigates
            to those third-party sites under their own privacy policies.
          </p>
        </section>

        <section className="privacy-section">
          <h3>Deleting Your Data</h3>
          <p>
            You can remove any project or library book directly inside LoopLine at any time, or
            clear all stored data using your browser&rsquo;s site data and storage settings.
          </p>
        </section>

        <div className="privacy-actions">
          <button type="button" className="btn btn-primary btn-sm" onClick={onClose}>
            Close
          </button>
        </div>
      </div>
    </ModalDialog>
  );
};
