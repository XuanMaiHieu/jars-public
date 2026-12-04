import { Stack } from "expo-router";
import { SearchScreen } from "../src/screens/search/search-screen";

export default function SearchRoute() {
  return (
    <>
      <Stack.Screen options={{ headerShown: false }} />
      <SearchScreen />
    </>
  );
}
