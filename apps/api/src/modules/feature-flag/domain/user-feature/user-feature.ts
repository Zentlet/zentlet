export type UserFeature = {
  userId: string;
  featureId: string;
  enabled: boolean;
  assignedBy: string;
  assignedAt: Date;
};

export type UserFeatureOverrides = Record<string, boolean>;
