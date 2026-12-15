import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { Tabs, usePathname } from 'expo-router';
import React from 'react';
import { ColorValue, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import AppHeader from '@/components/app/AppHeader';
import ThemeToggleButton from '@/components/app/ThemeToggleButton';
import { HapticTab } from '@/components/HapticTab';
import ActivityNotifier from '@/components/notifications/ActivityNotifier';
import ScheduledLiveReminder from '@/components/notifications/ScheduledLiveReminder';
import { CART_BUTTON_SIZE } from '@/components/shop/CartButton';
import { useI18n } from '@/contexts/LanguageContext';
import { makeStyles, useTheme } from '@/contexts/ThemeContext';

type IconName = React.ComponentProps<typeof Ionicons>['name'];

const TAB_BAR_HEIGHT = 56;
const CORNER_GAP = 14;

const tabIcon = (outline: IconName, filled: IconName) =>
	function TabIcon({ color, focused }: Readonly<{ color: ColorValue; focused: boolean }>) {
		return <Ionicons name={focused ? filled : outline} size={24} color={color as string} />;
	};

const HomeIcon = tabIcon('home-outline', 'home');
const LivesIcon = tabIcon('radio-outline', 'radio');
const ReplaysIcon = tabIcon('play-circle-outline', 'play-circle');
const ShopIcon = tabIcon('bag-handle-outline', 'bag-handle');

/** Center "Studio" button: always on its orange pill, like the web tab bar. */
function StudioIcon({ focused }: Readonly<{ focused: boolean }>) {
	const styles = useStyles();
	const { colors, gradient } = useTheme();

	return (
		<LinearGradient colors={gradient} start={{ x: 0, y: 0.5 }} end={{ x: 1, y: 0.5 }} style={styles.studioButton}>
			<Ionicons name={focused ? 'videocam' : 'videocam-outline'} size={20} color={colors.onBrand} />
		</LinearGradient>
	);
}

export default function TabLayout() {
	const styles = useStyles();
	const { t } = useI18n();
	const { colors, textScale } = useTheme();
	const insets = useSafeAreaInsets();
	const pathname = usePathname();

	// The cart button of the shop sits in the same corner: the theme button goes above it.
	const inShop = pathname.startsWith('/shop');
	const toggleBottom = TAB_BAR_HEIGHT + insets.bottom + CORNER_GAP + (inShop ? CART_BUTTON_SIZE + CORNER_GAP : 0);

	return (
		<View style={styles.root}>
			<AppHeader />
			<ScheduledLiveReminder />
			<Tabs
				screenOptions={{
					tabBarActiveTintColor: colors.orangeText,
					tabBarInactiveTintColor: colors.muted,
					headerShown: false,
					tabBarButton: HapticTab,
					// Five labels share the width of a phone: they grow less than the rest of the text.
					// The margin takes back the 5 px of padding of the tab: "Rediffusions" needs the whole width on a narrow phone.
					tabBarLabelStyle: { fontSize: Math.round(11 * Math.min(textScale, 1.15)), fontWeight: '600', letterSpacing: -0.2, marginHorizontal: -5 },
					tabBarStyle: {
						height: TAB_BAR_HEIGHT + insets.bottom,
						backgroundColor: colors.tabBar,
						borderTopColor: colors.border,
						borderTopWidth: StyleSheet.hairlineWidth,
					},
				}}>
				<Tabs.Screen name="index" options={{ title: t('nav.home'), tabBarIcon: HomeIcon }} />
				<Tabs.Screen name="lives" options={{ title: t('nav.lives'), tabBarIcon: LivesIcon }} />
				<Tabs.Screen
					name="studio"
					options={{
						title: t('nav.studio'),
						tabBarIcon: StudioIcon,
						tabBarAccessibilityLabel: t('nav.studio'),
					}}
				/>
				<Tabs.Screen name="replays" options={{ title: t('nav.replays'), tabBarIcon: ReplaysIcon }} />
				<Tabs.Screen name="shop" options={{ title: t('nav.shop'), tabBarIcon: ShopIcon }} />
				{/* Reached from the account menu, as on the web: it keeps the tab bar but has no tab. */}
				<Tabs.Screen name="profil" options={{ title: t('nav.profile'), href: null }} />
			</Tabs>
			<ThemeToggleButton style={{ right: inShop ? CORNER_GAP + (CART_BUTTON_SIZE - 44) / 2 : CORNER_GAP, bottom: toggleBottom }} />
			<ActivityNotifier />
		</View>
	);
}

const useStyles = makeStyles(({ colors }) => ({
	root: {
		flex: 1,
		backgroundColor: colors.bg,
	},
	studioButton: {
		// Same vertical footprint as the icons of the other tabs, so it never overlaps the label.
		borderRadius: 14,
		width: 44,
		height: 28,
		justifyContent: 'center',
		alignItems: 'center',
		boxShadow: `0px 3px 10px ${colors.orangeGlow}`,
		elevation: 2,
	},
}));
