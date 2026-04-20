import VideoTemplate from "@/components/video/VideoTemplate";
import FeatureCapture from "@/components/FeatureCapture";
import Thumbnail from "@/components/Thumbnail";
import Banner from "@/components/Banner";

export default function App() {
  const params = new URLSearchParams(window.location.search);
  const captureIdx = params.get('capture');

  if (captureIdx !== null) {
    return <FeatureCapture featureIndex={Number(captureIdx)} />;
  }

  if (params.has('thumbnail')) {
    return <Thumbnail />;
  }

  if (params.has('banner')) {
    return <Banner />;
  }

  return <VideoTemplate />;
}
