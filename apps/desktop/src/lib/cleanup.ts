/// Maps cleanup rule ids to their i18n key prefix. Rule names and explanations
/// live only in the translation files, never in the layout.
const RULE_KEYS: Record<string, string> = {
  "xcode.derived_data": "xcodeDerivedData",
  "xcode.device_support": "xcodeDeviceSupport",
  "xcode.simulator_caches": "xcodeSimulatorCaches",
  "xcode.module_cache": "xcodeModuleCache",
  "homebrew.cache": "homebrewCache",
  "npm.cache": "npmCache",
  "pnpm.store": "pnpmStore",
  "pip.cache": "pipCache",
  "cargo.registry": "cargoRegistry",
  "swiftpm.cache": "swiftpmCache",
  "gradle.caches": "gradleCaches",
  "user.caches": "userCaches",
  "xcode.archives": "xcodeArchives",
  "simulator.devices": "simulatorDevices",
};

export function cleanupRuleKey(ruleId: string): string {
  return RULE_KEYS[ruleId] ?? "userCaches";
}

export function cleanupRuleNameKey(ruleId: string): string {
  return `cleanupRule.${cleanupRuleKey(ruleId)}.name`;
}
