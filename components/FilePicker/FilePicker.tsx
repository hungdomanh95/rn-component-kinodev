import Icon from "assets/icons";
import React, { Fragment, useCallback, useState } from "react";
import {
  ActivityIndicator,
  Image,
  LayoutChangeEvent,
  Platform,
  StyleProp,
  TouchableOpacity,
  TouchableWithoutFeedback,
  View,
  ViewStyle,
} from "react-native";
import { DocumentPickerOptions, pick, types } from "react-native-document-picker";
import FastImage, { ImageStyle, Priority } from "react-native-fast-image";
import * as RnImagePicker from "react-native-image-picker";
import * as RnImgResize from "react-native-image-resizer";
import { colors, sizes } from "../../theme";
import { Row } from "../Row";
import { Space } from "../Space";
import { Text } from "../Typography";
import ButtonContainer from "./ButtonContainer";
import { convertData, formatFileSize, ResponsePickerType, totalFileSize, viewFile } from "./handleFile";
import { handlePermission } from "./permission";
import { resizeImage } from "./resizeImage";
import { styles } from "./style";

export type { ResponsePickerType };

// resizeImage's maxWidth/maxHeight are a bounding box, not a forced size —
// react-native-image-resizer keeps aspect ratio and never upscales, so
// capping both at this value shrinks large camera-roll photos (often
// 3000-4000px) while leaving already-small images untouched.
const MAX_UPLOAD_DIMENSION = 1600;

// Some previously-uploaded documents come back from the backend with a mismatched
// Content-Type (observed: a real PNG served as `image/jpeg`). Confirmed via a plain
// fetch() that the bytes are a well-formed image either way - a plain RN Image and
// the OS's own file viewer both render them fine. Glide (FastImage's Android
// decoder) is strict about this mismatch and fails every decode path for it, while
// iOS's FastImage (SDWebImage) is unaffected. Rather than patch Glide's behavior,
// fall back to plain RN Image (a different, more lenient decode path) on error.
type ThumbnailImageProps = {
  uri: string;
  style: StyleProp<ImageStyle>;
  priority?: Priority;
};

const ThumbnailImage: React.FC<ThumbnailImageProps> = ({ uri, style, priority }) => {
  const [useFallback, setUseFallback] = useState(false);

  if (useFallback) {
    return <Image style={style as any} source={{ uri }} />;
  }

  return (
    <FastImage style={style} source={{ uri, priority }} onError={() => setUseFallback(true)} />
  );
};

export type ButtonType = "multi" | "single";

export type FilePickerProps = {
  styleContainer?: StyleProp<ViewStyle>;
  title?: string;
  response?: RnImgResize.Response | undefined | any;
  setResponse?: (value: ResponsePickerType, id?: string) => void;
  removeImage?: (key: string, idx: number) => void;
  /**
   * Optional per-item guard controlling whether the remove ("x") button is shown.
   * Undefined (default) preserves old behavior: every item is removable.
   * Return `false` for an item to hide its remove button (e.g. a file the
   * system generated that the user must not be able to delete).
   */
  canRemoveItem?: (item: any) => boolean;
  required?: boolean;
  id?: string;
  limit?: number;
  type?: ButtonType;
  typePicker?: "camera" | "images" | "files" | "library" | "all" | "photo";
  setLoading?: () => void;
  removeLoading?: () => void;
  /**
   * Optional content rendered right after the title/count row, inside the
   * component's own bordered container (e.g. an upload-status badge). Lets
   * a host app attach status UI without it floating outside the card.
   */
  statusBadge?: React.ReactNode;
  /** Hiện số thứ tự (1, 2, 3...) trên mỗi file ở chế độ multi, dùng khi thứ tự có ý nghĩa (vd ghép PDF). */
  showOrder?: boolean;
  /** Trả true thì phủ lớp mờ + spinner lên file đó (vd file đang upload). */
  isItemUploading?: (item: any) => boolean;
  /** Ref callback cho từng ô file (multi), để màn cha đo vị trí rồi cuộn tới file. */
  itemRef?: (item: any) => (view: View | null) => void;
};

const FilePicker: React.FC<FilePickerProps> = (props) => {
  const {
    title,
    response = [],
    setResponse,
    required,
    id,
    typePicker = "library",
    limit = 100,
    type = "multi",
    setLoading,
    removeLoading,
    canRemoveItem,
    statusBadge,
    showOrder,
    isItemUploading,
    itemRef,
  } = props;

  const currentCount = response.filter((item: any) => item.documentType === id).length;
  const remainingSlots = Math.max(0, limit - currentCount);
  const isDisabled = currentCount >= limit;

  // Measured off the outer container (styles.container), not the item row itself:
  // the outer box's width is fixed by its parent chain's padding and never changes
  // based on what's rendered inside, so this can't feed back into itself. The item
  // row's own width, by contrast, shrinks/grows with its children - measuring that
  // instead caused an infinite resize loop.
  const [containerWidth, setContainerWidth] = useState<number>(0);
  const itemSize = containerWidth
    ? (containerWidth - 2 * sizes.spacing - 2 /* own borderWidth */ - 2 * sizes.spacing) / 3
    : undefined;

  const handleContainerLayout = (e: LayoutChangeEvent) => {
    const width = e.nativeEvent.layout.width;
    setContainerWidth((prev) => (prev !== width ? width : prev));
  };

  const removeImage = useCallback(
    (key: string, idx?: number) => {
      const imagesWithoutKey = response.filter((item: any) => item.documentType !== key);
      if (idx || idx === 0) {
        const imagesKey = response.filter((item: any) => item.documentType === key);
        setResponse?.([...imagesWithoutKey, ...imagesKey.slice(0, idx), ...imagesKey.slice(idx + 1)]);
      } else {
        setResponse?.(imagesWithoutKey);
      }
    },
    [response]
  );

  const handleOpenFile = (fileType: "local" | "link", path: string) => {
    setLoading?.();
    viewFile(fileType, path, () => removeLoading?.());
  };

  const handlePicker = async (pickType: "images" | "pdf" | "camera") => {
    const permissionType = pickType === "camera" ? "camera" : "library";
    const isGranted = await handlePermission(permissionType);
    if (!isGranted) return;

    const actionMap = {
      images: handleImagePick,
      pdf: onPickerPDF,
      camera: launchCamera,
    };
    setLoading?.();
    return actionMap[pickType]?.();
  };

  const handleImagePick = async () => {
    try {
      // PHPicker (chạy ngoài process) thay cho TLPhotoPicker: TLPhotoPicker crash trên iOS 26 khi thư viện ảnh
      // đổi lúc picker đang mở (photoLibraryDidChange -> performBatchUpdates assert).
      const responsePick = await RnImagePicker.launchImageLibrary({
        mediaType: "photo",
        selectionLimit: type === "single" ? 1 : remainingSlots,
      });
      if (responsePick.didCancel) return;
      if (responsePick.errorCode) throw new Error(responsePick.errorMessage ?? responsePick.errorCode);

      const resizedImages = await Promise.all(
        (responsePick.assets ?? []).map((image) =>
          resizeImage({ path: image.uri!, maxWidth: MAX_UPLOAD_DIMENSION, maxHeight: MAX_UPLOAD_DIMENSION })
        )
      );
      const validImages = resizedImages.filter(Boolean);
      if (validImages.length === 0) return;
      const payload = convertData(validImages, String(id));
      setResponse?.([...response, ...payload]);
    } catch (error) {
      console.log("Error: Image picker", error);
    } finally {
      removeLoading?.();
    }
  };

  const onPickerPDF = async () => {
    try {
      const config: DocumentPickerOptions = {
        allowMultiSelection: true,
        type: [types.pdf],
        mode: "open",
        copyTo: "documentDirectory",
      };
      const responsePick = await pick(config);
      // react-native-document-picker's pick() has no max-selection option
      // (unlike openPicker's maxSelectedAssets for images), so cap the
      // result to the remaining slots after the fact instead.
      const limitedPick = type === "single" ? responsePick.slice(0, 1) : responsePick.slice(0, remainingSlots);
      const payload = convertData(limitedPick, String(id));
      setResponse?.([...response, ...payload]);
    } catch (error) {
      console.log("Error: PDF picker", error);
    } finally {
      removeLoading?.();
    }
  };

  const launchCamera = async () => {
    try {
      const resultCamera = await RnImagePicker.launchCamera({
        mediaType: "photo",
        cameraType: "back",
        quality: Platform.OS === "ios" ? 0.6 : 1,
      });
      if (resultCamera.didCancel || !resultCamera.assets?.[0]?.uri) return;

      const imgResize = await resizeImage({
        path: resultCamera.assets[0].uri,
        maxWidth: MAX_UPLOAD_DIMENSION,
        maxHeight: MAX_UPLOAD_DIMENSION,
      });
      if (!imgResize) return;

      const payload = convertData([imgResize], String(id));
      setResponse?.([...response, ...payload]);
    } catch (error) {
      console.log("Error: Camera picker", error);
    } finally {
      removeLoading?.();
    }
  };

  const files = response.filter((item: any) => item.documentType === id);

  switch (type) {
    case "multi":
      return (
        <View style={[styles.container, props.styleContainer]} onLayout={handleContainerLayout}>
          <Row style={{ justifyContent: "space-between", alignItems: "center" }}>
            <Row style={{ alignItems: "center", flex: 1, flexWrap: "wrap" }}>
              <Text style={{ fontWeight: "700", fontSize: 13, color: colors.primary }}>
                {title ?? "Upload"}
                {required && <Text style={{ color: colors.red }}> *</Text>}
              </Text>
              <Text style={styles.textCount}>{` ( ${files.length} / ${limit} )`}</Text>
              {statusBadge}
            </Row>
            {!!totalFileSize(files) && <Text style={[styles.textTotal, { marginLeft: 8 }]}>{totalFileSize(files)}</Text>}
          </Row>
          <View style={styles.content}>
            {response.filter((item: any) => item.documentType === id)?.length > 0 ? (
              <>
                {response
                  .filter((item: any) => item.documentType === id)
                  .map((item: any, idx: number) => (
                    <View style={[styles.itemWrapper, itemSize ? { width: itemSize } : null]} key={idx} ref={itemRef?.(item)} collapsable={false}>
                    <View style={[styles.itemUpload, itemSize ? { width: itemSize, height: itemSize } : null, { marginBottom: 0 }]}>
                      {showOrder && (
                        <View style={styles.orderBadge} pointerEvents="none">
                          <Text style={styles.orderBadgeText}>{idx + 1}</Text>
                        </View>
                      )}
                      {(!canRemoveItem || canRemoveItem(item)) && (
                        <TouchableOpacity style={styles.buttonRemove} onPress={() => removeImage(item.documentType, idx)}>
                          <Icon name="x" color={colors.darkGray} size={15} />
                        </TouchableOpacity>
                      )}
                      <TouchableWithoutFeedback
                        onPress={() => handleOpenFile(item?.path?.includes("http") ? "link" : "local", item?.path)}
                      >
                        {item?.path?.split(/[#?]/)[0]?.split(".")?.pop()?.trim() === "pdf" || item.type === "application/pdf" ? (
                          <View style={styles.viewPDF}>
                            <Icon name="pdf" color={colors.white} size={40} />
                          </View>
                        ) : (
                          // View bọc ngoài (cùng style absolute phủ ô, để ảnh bên trong không co về 0): TouchableWithoutFeedback chèn props chạm vào child, ThumbnailImage không chuyển tiếp xuống native
                          <View style={styles.viewIMAGE}>
                            <ThumbnailImage style={styles.viewIMAGE} uri={item?.path} />
                          </View>
                        )}
                      </TouchableWithoutFeedback>
                      {isItemUploading?.(item) && (
                        <View style={styles.uploadingOverlay} pointerEvents="none">
                          <ActivityIndicator color={colors.white} />
                        </View>
                      )}
                      {!!formatFileSize(item.size) && (
                        <View style={styles.sizeBadge} pointerEvents="none">
                          <Text style={styles.sizeBadgeText}>{formatFileSize(item.size)}</Text>
                        </View>
                      )}
                    </View>
                      {item.type === "application/pdf" && (
                        <Text style={styles.nameFile} numberOfLines={2}>
                          {item.name}
                        </Text>
                      )}
                    </View>
                  ))}
              </>
            ) : (
              <View style={[styles.itemUpload, itemSize ? { width: itemSize, height: itemSize } : null]}>
                <Icon name="image-outline" color={colors.darkGray} size={30} />
              </View>
            )}
          </View>
          <ButtonContainer typePicker={typePicker} disabled={isDisabled} handlePicker={handlePicker} />
        </View>
      );

    case "single":
      return (
        <View style={[styles.containerSingle, props.styleContainer]}>
          <Text style={{ fontWeight: "700", fontSize: 13, color: colors.primary }}>
            {title ?? "Upload"}
            {required && <Text style={{ color: colors.red }}> *</Text>}
          </Text>
          <Space size="small" />
          <View style={styles.itemUpload}>
            {response.filter((item: any) => item.documentType === id)?.length > 0 ? (
              <>
                {response
                  .filter((item: any) => item.documentType === id)
                  .map((item: any, idx: number) => (
                    <Fragment key={idx}>
                      {(!canRemoveItem || canRemoveItem(item)) && (
                        <TouchableOpacity style={styles.buttonRemove} onPress={() => removeImage(item.documentType, 0)}>
                          <Icon name="x" color={colors.darkGray} size={15} />
                        </TouchableOpacity>
                      )}
                      <TouchableWithoutFeedback
                        onPress={() => handleOpenFile(item?.path?.includes("http") ? "link" : "local", item?.path)}
                      >
                        <View style={styles.viewIMAGE}>
                          <ThumbnailImage style={styles.viewIMAGE} uri={item?.path} priority={FastImage.priority.high} />
                        </View>
                      </TouchableWithoutFeedback>
                      {isItemUploading?.(item) && (
                        <View style={styles.uploadingOverlay} pointerEvents="none">
                          <ActivityIndicator color={colors.white} />
                        </View>
                      )}
                      {!!formatFileSize(item.size) && (
                        <View style={[styles.sizeBadge, { left: 6, bottom: 6 }]} pointerEvents="none">
                          <Text style={styles.sizeBadgeText}>{formatFileSize(item.size)}</Text>
                        </View>
                      )}
                    </Fragment>
                  ))}
              </>
            ) : (
              <ButtonContainer type={type} typePicker={typePicker} disabled={isDisabled} handlePicker={handlePicker} />
            )}
          </View>
        </View>
      );

    default:
      return null;
  }
};

export default FilePicker;
