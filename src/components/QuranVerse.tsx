import React, { memo } from 'react';
import AyahNumber from './AyahNumber';

import { FormattedQuranText } from './FormattedQuranText';

interface QuranVerseProps {
  text: string;
  number?: number;
  className?: string;
  center?: boolean;
}

/**
 * QuranVerse component for displaying Quranic text with the correct font and styling.
 * It uses the 'quran-text' class defined in index.css which points to the KFGQPC Hafs V3.0 font.
 */
const QuranVerse = memo(({ text, number, className = "", center = false }: QuranVerseProps) => {
  return (
    <div className={`${center ? 'quran-text-center' : 'quran-text'} my-2 select-none ${className}`} dir="rtl">
      <span className="inline-block max-w-full px-2">
        <FormattedQuranText text={text} />
        {number !== undefined && (
          <>
            {" "}
            <AyahNumber 
              number={number} 
              size="lg" 
              className="align-middle"
            />
            {" "}
          </>
        )}
      </span>
    </div>
  );
});

export default QuranVerse;
