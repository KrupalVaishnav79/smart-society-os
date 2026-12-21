import mongoose from "mongoose";
export type Entry = {
  tenantId: string;
  kind: "admin" | "viewer" | "unit" | "notice" | "login" | "logout";
  key: string;
  actor: string;
  label: string;
  detail: string;
  hash?: string;
  created: number;
};
type Query = Partial<Pick<Entry, "tenantId" | "key" | "kind">>;
export interface Store {
  add(data: Entry): Promise<void>;
  list(query: Query): Promise<Entry[]>;
  ready(): Promise<boolean>;
}
export async function connect(
  uri: string | undefined,
  local?: string,
): Promise<Store> {
  if (uri) {
    await mongoose.connect(uri, {
      dbName: "trishank_smart_living_360",
      serverSelectionTimeoutMS: 10000,
    });
    const schema = new mongoose.Schema<Entry>({
      tenantId: String,
      kind: String,
      key: String,
      actor: String,
      label: String,
      detail: String,
      hash: String,
      created: Number,
    });
    schema.index({ key: 1 }, { unique: true });
    schema.index({ tenantId: 1, created: -1 });
    const EntryModel = mongoose.model("SocietyEntry", schema);
    await EntryModel.createIndexes();
    return {
      async add(data) {
        await EntryModel.create(data);
      },
      async list(query) {
        return EntryModel.find(query).sort({ created: -1 }).lean();
      },
      async ready() {
        await mongoose.connection.db!.admin().ping();
        return true;
      },
    };
  }
  if (!local || process.env.RENDER || process.env.NODE_ENV === "production")
    throw Error("MONGODB_URI required");
  const { DatabaseSync } = await import("node:sqlite");
  const db = new DatabaseSync(local);
  db.exec(
    "CREATE TABLE IF NOT EXISTS entries(kind TEXT,id TEXT,data TEXT,PRIMARY KEY(id))",
  );
  return {
    async add(data) {
      db.prepare("INSERT INTO entries VALUES (?,?,?)").run(
        data.kind,
        data.key,
        JSON.stringify(data),
      );
    },
    async list(query) {
      return db
        .prepare("SELECT data FROM entries ORDER BY rowid DESC")
        .all()
        .map((row) => JSON.parse(String(row.data)) as Entry)
        .filter((row) =>
          Object.entries(query).every(
            ([key, value]) => row[key as keyof Query] === value,
          ),
        );
    },
    async ready() {
      return true;
    },
  };
}
