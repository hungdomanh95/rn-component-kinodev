import { StyleSheet } from "react-native";
import { colors, sizes } from "../../theme";

// Fallback size used only for the very first render, before the "content" row
// has reported its real measured width via onLayout (see FilePicker.tsx).
// Exact sizing can't be computed from screenWidth alone because it depends on
// however much padding/border the screens embedding this component add around it.
const WIDTH_CONTAINER_MULTI = sizes.screenWidth - 6 * sizes.spacing;
const SIZE_ITEM_MULTI = (WIDTH_CONTAINER_MULTI - 2 * sizes.spacing) / 3;

export const styles = StyleSheet.create({
  container: {
    backgroundColor: "#FFF",
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "rgba(24, 68, 120, 0.5)",
    paddingHorizontal: sizes.spacing,
    paddingTop: sizes.spacing,
    marginBottom: sizes.spacing,
  },
  content: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: sizes.spacing,
    marginTop: sizes.spacing,
  },
  containerSingle: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
  },
  itemWrapper: {
    width: SIZE_ITEM_MULTI,
    marginBottom: sizes.spacing,
  },
  itemUpload: {
    width: SIZE_ITEM_MULTI,
    height: SIZE_ITEM_MULTI,
    borderWidth: 1,
    borderColor: "rgba(24, 68, 120, 0.5)",
    borderStyle: "dashed",
    borderRadius: 7,
    justifyContent: "center",
    alignItems: "center",
    marginBottom: sizes.spacing,
    padding: 8,
    backgroundColor: colors.lightGray,
  },
  buttonRemove: {
    position: "absolute",
    zIndex: 1,
    right: 5,
    top: 5,
    borderRadius: 50,
    width: 20,
    height: 20,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "rgba(0,0,0,0.3)",
  },
  orderBadge: {
    position: "absolute",
    zIndex: 1,
    left: 5,
    top: 5,
    minWidth: 22,
    height: 22,
    paddingHorizontal: 6,
    borderRadius: 11,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: colors.secondary,
  },
  orderBadgeText: {
    fontSize: 12,
    fontWeight: "700",
    color: colors.white,
  },
  viewPDF: {
    width: "100%",
    height: "100%",
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: colors.primary,
    borderRadius: 6,
  },
  viewIMAGE: {
    position: "absolute",
    top: 0,
    right: 0,
    left: 0,
    bottom: 0,
    borderRadius: 6,
  },
  nameFile: {
    fontSize: 11,
    color: colors.black,
    textAlign: "center",
    marginTop: 4,
  },
  uploadingOverlay: {
    ...StyleSheet.absoluteFillObject,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 8,
    backgroundColor: "rgba(0,0,0,0.45)",
  },
  sizeBadge: {
    position: "absolute",
    left: 12,
    bottom: 12,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    backgroundColor: "rgba(0,0,0,0.65)",
  },
  sizeBadgeText: {
    fontSize: 11,
    fontWeight: "600",
    color: colors.white,
  },
  textTotal: {
    fontSize: 15,
    fontWeight: "700",
    color: colors.secondary,
  },
  textCount: {
    fontSize: 12,
    color: colors.gray,
  },
});
