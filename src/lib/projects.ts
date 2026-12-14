/** Shared (client + server) project types. */
export interface CsvInfo {
	delimiter: string;
	headers: string[];
	rowCount: number;
}

export interface Project {
	id: string;
	name: string;
	createdAt: string;
	updatedAt: string;
	csv: CsvInfo;
	/** Headers of the columns that contain HTML; rules only apply to these. */
	htmlColumns: string[];
	/** Rules are enabled unless listed here, so new rules are on in every project. */
	disabledRuleIds: string[];
}

export interface CreateProjectInput {
	name: string;
	/** Raw CSV text, stored verbatim as `source.csv`. */
	csv: string;
	htmlColumns: string[];
	/** Optional; auto-detected when omitted. */
	delimiter?: string;
}

export interface UpdateProjectInput {
	name?: string;
	htmlColumns?: string[];
	disabledRuleIds?: string[];
}
