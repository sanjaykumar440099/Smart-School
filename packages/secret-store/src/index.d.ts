export interface SchoolDatabaseCredentials {
  connectionString: string;
  databaseName: string;
  username: string;
  password: string;
}

export declare class LocalEncryptedSecretStore {
  constructor(options?: { directory?: string; key?: string });
  put(secretReference: string, value: SchoolDatabaseCredentials): Promise<void>;
  get(secretReference: string): Promise<SchoolDatabaseCredentials>;
  delete(secretReference: string): Promise<void>;
}
