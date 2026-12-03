import { Box } from "ink";

import LiveStreamsList from "../live-streams/LiveStreamsList.tsx";

export default function LiveStreamsLayout() {
  return (
    <Box
      flexDirection="column"
      flexGrow={1}
    >
      <LiveStreamsList />
    </Box>
  );
}
