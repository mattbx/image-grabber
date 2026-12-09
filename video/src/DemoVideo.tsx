import React from "react";
import { linearTiming, TransitionSeries } from "@remotion/transitions";
import { fade } from "@remotion/transitions/fade";
import { Intro } from "./scenes/Intro";
import { PickFolder } from "./scenes/PickFolder";
import { SaveImages } from "./scenes/SaveImages";
import { Outro } from "./scenes/Outro";

// 75 + 240 + 330 + 100 - 2 * 15 = 715 frames
export const DemoVideo: React.FC = () => (
  <TransitionSeries>
    <TransitionSeries.Sequence durationInFrames={75}>
      <Intro />
    </TransitionSeries.Sequence>
    <TransitionSeries.Transition presentation={fade()} timing={linearTiming({ durationInFrames: 15 })} />
    <TransitionSeries.Sequence durationInFrames={240}>
      <PickFolder />
    </TransitionSeries.Sequence>
    <TransitionSeries.Sequence durationInFrames={330}>
      <SaveImages />
    </TransitionSeries.Sequence>
    <TransitionSeries.Transition presentation={fade()} timing={linearTiming({ durationInFrames: 15 })} />
    <TransitionSeries.Sequence durationInFrames={100}>
      <Outro />
    </TransitionSeries.Sequence>
  </TransitionSeries>
);
