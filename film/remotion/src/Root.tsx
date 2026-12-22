import React from 'react';
import {Composition} from 'remotion';
import {Film, TOTAL} from './Film';
import {Intro, INTRO_TOTAL} from './Intro';
import {FPS, H, W} from './ui';

export const Root: React.FC = () => (
  <>
    <Composition id="Film" component={Film} durationInFrames={Math.round(TOTAL * FPS)} fps={FPS} width={W} height={H} />
    <Composition id="Intro" component={Intro} durationInFrames={Math.round(INTRO_TOTAL * FPS)} fps={FPS} width={W} height={H} />
  </>
);
