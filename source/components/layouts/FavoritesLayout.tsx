import { Box } from "ink";

import FavoritesList from "../favorites/FavoritesList.tsx";

export default function FavoritesLayout() {
  return (
    <Box
      flexDirection="column"
      flexGrow={1}
    >
      <FavoritesList />
    </Box>
  );
}
