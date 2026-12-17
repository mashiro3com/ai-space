CREATE TABLE family_members (
  space_id TEXT NOT NULL REFERENCES spaces(id),
  email TEXT NOT NULL,
  added TEXT NOT NULL,
  PRIMARY KEY (space_id,email)
);
CREATE INDEX family_members_email ON family_members(email);
