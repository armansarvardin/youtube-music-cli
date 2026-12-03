import { Box } from "ink";

import RadioStationsList from "../radio/RadioStationsList.tsx";

export default function RadioStreamsLayout() {
  return (
    <Box
      flexDirection="column"
      flexGrow={1}
    >
      <RadioStationsList />
    </Box>
  );
}
