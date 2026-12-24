import { memo, useCallback, useEffect, useRef } from "react";
import type { ListRenderItemInfo, NativeScrollEvent, NativeSyntheticEvent } from "react-native";
import { FlatList, Platform, StyleSheet, View } from "react-native";
import { useReducedMotion } from "react-native-reanimated";
import { router } from "expo-router";
import { CARD, describeGroupCard, LayeredGroupCard, StageFab } from "@/components/groups/LayeredGroupCard";
import { CarouselPager } from "@/features/home/groups/CarouselPager";
import type { Group, TransactionItem } from "@/features/ledger/types";

export function clampIndex(value: number, count: number) {
  return Math.min(Math.max(0, value), Math.max(0, count - 1));
}

type GroupCarouselProps = {
  groups: Group[];
  /** The chosen group's id; undefined means the first one. */
  selectedId: string | undefined;
  onSelect: (id: string | undefined) => void;
  rowsByGroup: ReadonlyMap<string, readonly TransactionItem[]>;
  currentUserId: string;
  card: { width: number; height: number };
  /** The width of the column the cards scroll in. */
  column: number;
  height: number;
  /** Space above the cards. */
  gap: number;
};

/** The group cards: swipe or use the pager to choose one, tap to open it, plus to add an expense to it. */
export function GroupCarousel({ groups, selectedId, onSelect, rowsByGroup, currentUserId, card, column, height, gap }: GroupCarouselProps) {
  const reduceMotion = useReducedMotion();
  const listRef = useRef<FlatList<Group>>(null);
  const snap = card.width + CARD.GAP;
  const selectedIndex = clampIndex(groups.findIndex((group) => group.id === selectedId), groups.length);
  const selected = groups[selectedIndex];

  // A refresh that removes the selected group falls back to the first card.
  useEffect(() => {
    if (selectedId && !groups.some((group) => group.id === selectedId)) {
      onSelect(undefined);
      listRef.current?.scrollToOffset({ offset: 0, animated: false });
    }
  }, [groups, onSelect, selectedId]);

  const onMomentumScrollEnd = useCallback((event: NativeSyntheticEvent<NativeScrollEvent>) => {
    const next = groups[clampIndex(Math.round(event.nativeEvent.contentOffset.x / snap), groups.length)];
    if (next) onSelect(next.id);
  }, [groups, onSelect, snap]);

  const showGroup = useCallback((index: number) => {
    const next = groups[clampIndex(index, groups.length)];
    if (!next) return;
    onSelect(next.id);
    listRef.current?.scrollToOffset({ offset: clampIndex(index, groups.length) * snap, animated: !reduceMotion });
  }, [groups, onSelect, reduceMotion, snap]);

  const renderItem = useCallback(({ item }: ListRenderItemInfo<Group>) => (
    <GroupSlide group={item} hasActivity={(rowsByGroup.get(item.id)?.length ?? 0) > 0} currentUserId={currentUserId} width={card.width} height={card.height} />
  ), [card.height, card.width, currentUserId, rowsByGroup]);

  const getItemLayout = useCallback((_: ArrayLike<Group> | null | undefined, index: number) => ({
    // FlatList measures content, not the container's stage padding. Include the separator so this
    // virtual measurement matches `snapToInterval`; otherwise a swipe can settle between cards.
    length: snap,
    offset: index * snap,
    index,
  }), [snap]);

  return (
    <>
      <View style={{ marginTop: gap }}>
        <View style={{ height }}>
          <FlatList
            ref={listRef}
            data={groups}
            keyExtractor={(group) => group.id}
            renderItem={renderItem}
            horizontal
            showsHorizontalScrollIndicator={false}
            ItemSeparatorComponent={CardSeparator}
            snapToInterval={snap}
            snapToAlignment="start"
            decelerationRate="fast"
            disableIntervalMomentum
            directionalLockEnabled
            nestedScrollEnabled
            getItemLayout={getItemLayout}
            windowSize={5}
            initialNumToRender={3}
            style={[styles.carousel, { height }]}
            contentContainerStyle={{
              paddingLeft: CARD.STAGE_LEFT,
              paddingRight: Math.max(0, column - CARD.STAGE_LEFT - card.width),
              paddingTop: CARD.PAD_TOP,
              paddingBottom: CARD.PAD_BOTTOM,
            }}
            onMomentumScrollEnd={onMomentumScrollEnd}
            // React Native Web does not fire momentum events, so the web build also follows plain scroll events.
            onScroll={Platform.OS === "web" ? onMomentumScrollEnd : undefined}
            scrollEventThrottle={32}
          />
          {selected ? (
            <StageFab
              cardHeight={card.height}
              onPress={() => router.push({ pathname: "/expense/new", params: { groupId: selected.id } })}
              accessibilityLabel={`Add expense to ${selected.name}`}
            />
          ) : null}
        </View>
      </View>
      {groups.length > 1 ? <CarouselPager groups={groups} index={selectedIndex} cardWidth={card.width} onSelect={showGroup} /> : null}
    </>
  );
}

function CardSeparator() {
  return <View style={separatorStyle} />;
}

const GroupSlide = memo(function GroupSlide({ group, hasActivity, currentUserId, width, height }: { group: Group; hasActivity: boolean; currentUserId: string; width: number; height: number }) {
  const card = describeGroupCard(group, hasActivity, currentUserId);
  const groupId = group.id;
  const open = useCallback(() => router.push({ pathname: "/group/[id]", params: { id: groupId } }), [groupId]);
  return (
    <LayeredGroupCard
      variant="hero"
      width={width}
      height={height}
      skin={card.skin}
      art="full"
      glyph="users"
      name={card.name}
      currency={card.currency}
      label="Your position"
      amount={card.amount}
      meta={card.meta}
      chip={card.chip}
      accessibilityLabel={card.accessibilityLabel}
      accessibilityHint="Opens the group"
      onPress={open}
    />
  );
});

const separatorStyle = { width: CARD.GAP } as const;

const styles = StyleSheet.create({
  carousel: {
    flexGrow: 0,
  },
});
