export type Role = "member" | "admin";

export type User = {
  id: string;
  username: string;
  displayName: string;
  avatarUrl: string | null;
  role: Role;
};

export type ErrorResponse = {
  error: string;
};

export type GameStatus = "available" | "retired";

export type Member = {
  id: string;
  displayName: string;
};

export type Game = {
  id: string;
  ownerId: string;
  ownerName: string;
  ownerAvatarUrl: string | null;
  registeredById: string | null;
  registeredByName: string | null;
  title: string;
  minPlayers: number;
  maxPlayers: number | null;
  playTimeMin: number | null;
  playTimeMax: number | null;
  note: string | null;
  bggId: number | null;
  bgaSlug: string | null;
  status: GameStatus;
  thumbnailUrl: string | null;
  createdAt: number;
  updatedAt: number;
};

export type GamePhoto = {
  id: string;
  url: string;
  width: number | null;
  height: number | null;
  sortOrder: number;
  createdAt: number;
};

export type GameListItem = Game & { playedByMe: boolean };

export type PlayExperience = {
  hasPlayHistory: boolean;
  playedByMe: boolean;
  playedMembers: Pick<User, "id" | "displayName" | "avatarUrl">[];
};

export type GameDetail = Game &
  PlayExperience & {
    photos: GamePhoto[];
  };

export type CreateGameRequest = {
  title: string;
  minPlayers: number;
  maxPlayers?: number | null;
  playTimeMin?: number | null;
  playTimeMax?: number | null;
  note?: string | null;
  bggId?: number | null;
  bgaSlug?: string | null;
  // 未指定なら登録操作をしたユーザー自身を所有者とする
  ownerId?: string;
};

export type UpdateGameRequest = Partial<CreateGameRequest> & {
  status?: GameStatus;
};
