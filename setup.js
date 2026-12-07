import '@testing-library/jest-dom/vitest';

// jsdom does not implement scrolling or media playback.
if (typeof window !== "undefined") window.scrollTo = () => {};
