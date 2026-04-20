import VideoTemplate from "@/components/video/VideoTemplate";
import FeatureCapture from "@/components/FeatureCapture";
import Thumbnail from "@/components/Thumbnail";

export default function App() {
  const params = new URLSearchParams(window.location.search);
  const captureIdx = params.get('capture');

  if (captureIdx !== null) {
    return <FeatureCapture featureIndex={Number(captureIdx)} />;
  }

  if (params.has('thumbnail')) {
    return <Thumbnail />;
  }

  return <VideoTemplate />;
}
