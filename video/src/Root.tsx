import React from "react";
import { Composition, Folder } from "remotion";
import { DemoVideo } from "./DemoVideo";
import { Intro } from "./scenes/Intro";
import { PickFolder } from "./scenes/PickFolder";
import { SaveImages } from "./scenes/SaveImages";
import { Outro } from "./scenes/Outro";
import { StoreShot } from "./scenes/StoreShot";

export const RemotionRoot: React.FC = () => (
  <>
    <Composition id="DemoVideo" component={DemoVideo} durationInFrames={455} fps={30} width={1920} height={1080} />
    <Folder name="Scenes">
      <Composition id="Intro" component={Intro} durationInFrames={50} fps={30} width={1920} height={1080} />
      <Composition id="PickFolder" component={PickFolder} durationInFrames={150} fps={30} width={1920} height={1080} />
      <Composition id="SaveImages" component={SaveImages} durationInFrames={215} fps={30} width={1920} height={1080} />
      <Composition id="Outro" component={Outro} durationInFrames={70} fps={30} width={1920} height={1080} />
    </Folder>
    <Folder name="Store">
      <Composition id="Store-save" component={StoreShot} defaultProps={{ shot: "save" as const }} durationInFrames={1} fps={30} width={1280} height={800} />
      <Composition id="Store-viewer" component={StoreShot} defaultProps={{ shot: "viewer" as const }} durationInFrames={1} fps={30} width={1280} height={800} />
      <Composition id="Store-open" component={StoreShot} defaultProps={{ shot: "open" as const }} durationInFrames={1} fps={30} width={1280} height={800} />
    </Folder>
  </>
);
