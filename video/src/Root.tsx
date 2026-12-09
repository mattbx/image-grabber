import React from "react";
import { Composition, Folder } from "remotion";
import { DemoVideo } from "./DemoVideo";
import { Intro } from "./scenes/Intro";
import { PickFolder } from "./scenes/PickFolder";
import { SaveImages } from "./scenes/SaveImages";
import { Outro } from "./scenes/Outro";

export const RemotionRoot: React.FC = () => (
  <>
    <Composition id="DemoVideo" component={DemoVideo} durationInFrames={715} fps={30} width={1920} height={1080} />
    <Folder name="Scenes">
      <Composition id="Intro" component={Intro} durationInFrames={75} fps={30} width={1920} height={1080} />
      <Composition id="PickFolder" component={PickFolder} durationInFrames={240} fps={30} width={1920} height={1080} />
      <Composition id="SaveImages" component={SaveImages} durationInFrames={330} fps={30} width={1920} height={1080} />
      <Composition id="Outro" component={Outro} durationInFrames={100} fps={30} width={1920} height={1080} />
    </Folder>
  </>
);
