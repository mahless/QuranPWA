import React from 'react';
import { FormattedQuranText } from '../components/FormattedQuranText';

export type HadithTextSegment =
  | { type: 'text'; value: string }
  | { type: 'quran'; ayahs: string[] };

export type StoryTextSegment =
  | HadithTextSegment
  | { type: 'pbuh' };

/**
 * Splits story text into plain prose, "(عليه السلام)" markers, and braced
 * Quranic quotes `{ayah1 * ayah2}` without mutating surrounding prose.
 */
export const parseStorySegments = (text: string | undefined): StoryTextSegment[] => {
  if (!text) return [];

  const parts = text.split(/(\{[^}]+\}|عليه السلام)/g);
  const segments: StoryTextSegment[] = [];

  for (const part of parts) {
    if (!part) continue;
    if (part === 'عليه السلام') {
      segments.push({ type: 'pbuh' });
    } else if (part.startsWith('{') && part.endsWith('}')) {
      const inner = part.slice(1, -1).trim();
      const ayahs = inner
        .split('*')
        .map((ayah) => ayah.trim())
        .filter(Boolean);
      if (ayahs.length > 0) {
        segments.push({ type: 'quran', ayahs });
      }
    } else {
      segments.push({ type: 'text', value: part });
    }
  }

  return segments;
};

/**
 * Formats occurrences of "عليه السلام" (Peace Be Upon Him) in the given text
 * by wrapping them in parentheses and reducing their font size to half.
 */
export const formatPeaceBeUponHim = (text: string | undefined): React.ReactNode => {
  if (!text) return text;

  const parts = text.split(/(عليه السلام)/g);

  return parts.map((part, index) => {
    if (part === 'عليه السلام') {
      return (
        <span key={index} className="text-[0.5em] mx-1 opacity-80 inline-block align-middle font-normal">
          (عليه السلام)
        </span>
      );
    }
    return part;
  });
};

export interface QuranFormatOptions {
  compact?: boolean;
  inheritFontSize?: boolean;
}

export const AyahSeparator: React.FC = () => (
  <span
    className="inline-flex items-center justify-center align-middle mx-1.5 text-amber-700/80 dark:text-amber-400/85 select-none"
    aria-hidden="true"
  >
    <svg
      viewBox="0 0 24 24"
      className="w-[0.72em] h-[0.72em]"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
    >
      <rect x="5.5" y="5.5" width="13" height="13" rx="1" />
      <rect x="5.5" y="5.5" width="13" height="13" rx="1" transform="rotate(45 12 12)" />
      <circle cx="12" cy="12" r="2" fill="currentColor" stroke="none" />
    </svg>
  </span>
);

/**
 * Splits text containing ornate `﴿ayah1 * ayah2﴾` Quran quotes (such as Sahihayn hadiths)
 * into plain text segments and Quranic ayah arrays without mutating surrounding prose.
 */
export const parseHadithSegments = (text: string | undefined): HadithTextSegment[] => {
  if (!text) return [];

  const parts = text.split(/(﴿[^﴾]+﴾)/g);
  const segments: HadithTextSegment[] = [];

  for (const part of parts) {
    if (!part) continue;
    if (part.startsWith('﴿') && part.endsWith('﴾')) {
      const inner = part.slice(1, -1).trim();
      const ayahs = inner
        .split('*')
        .map((ayah) => ayah.trim())
        .filter(Boolean);
      if (ayahs.length > 0) {
        segments.push({ type: 'quran', ayahs });
      }
    } else {
      segments.push({ type: 'text', value: part });
    }
  }

  return segments;
};

const renderQuranQuoteSpan = (
  ayahs: string[],
  key: React.Key,
  options?: QuranFormatOptions
) => {
  const sizeClass = options?.inheritFontSize
    ? '!text-[1em]'
    : options?.compact
      ? 'text-[1.12em]'
      : 'text-[1.24em]';

  return (
    <span
      key={key}
      data-quran-quote="true"
      className={`quran-name ${sizeClass} text-primary dark:text-emerald-300 font-normal inline`}
      dir="rtl"
    >
      <span className="text-amber-700/80 dark:text-amber-400/85 font-sans font-normal select-none pe-[0.12em]">
        {'\uFD3F'}
      </span>
      {ayahs.map((ayah, ayahIndex) => (
        <React.Fragment key={ayahIndex}>
          {ayahIndex > 0 && <AyahSeparator />}
          <FormattedQuranText text={ayah} />
        </React.Fragment>
      ))}
      <span className="text-amber-700/80 dark:text-amber-400/85 font-sans font-normal select-none ps-[0.14em]">
        {'\uFD3E'}
      </span>
    </span>
  );
};

/**
 * Formats full prose text containing `{...}` Quranic quotes and `(عليه السلام)` markers:
 * renders Quranic quotes in the offline KFGQPC UthmanTaha Mushaf font inside ornate
 * `﴿ ... ﴾` brackets with proper Wide Kaf, Iqlab, and stop-mark spacing.
 */
export const formatStoryContent = (
  text: string | undefined,
  options?: QuranFormatOptions
): React.ReactNode => {
  if (!text) return text;

  const segments = parseStorySegments(text);

  return segments.map((segment, index) => {
    if (segment.type === 'pbuh') {
      return (
        <span key={index} className="text-[0.5em] mx-1 opacity-80 inline-block align-middle font-normal">
          (عليه السلام)
        </span>
      );
    }

    if (segment.type === 'quran') {
      return renderQuranQuoteSpan(segment.ayahs, index, options);
    }

    return <React.Fragment key={index}>{segment.value}</React.Fragment>;
  });
};

/**
 * Formats hadith texts containing ornate `﴿...﴾` Quranic citations so embedded
 * ayahs render cleanly in UthmanTaha with stop-mark spacing, AyahSeparator, and highlight.
 */
export const formatHadithContent = (
  text: string | undefined,
  options?: QuranFormatOptions
): React.ReactNode => {
  if (!text) return text;

  const segments = parseHadithSegments(text);

  return segments.map((segment, index) => {
    if (segment.type === 'quran') {
      return renderQuranQuoteSpan(segment.ayahs, index, {
        inheritFontSize: true,
        ...options,
      });
    }

    return <React.Fragment key={index}>{segment.value}</React.Fragment>;
  });
};
