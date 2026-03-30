import VideoTemplate from "@/components/video/VideoTemplate";
import FeatureCapture from "@/components/FeatureCapture";

export default function App() {
  const params = new URLSearchParams(window.location.search);
  const captureIdx = params.get('capture');

  if (captureIdx !== null) {
    return <FeatureCapture featureIndex={Number(captureIdx)} />;
  }

  return <VideoTemplate />;
}
