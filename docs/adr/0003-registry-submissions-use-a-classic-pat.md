# Registry submissions use a classic PAT

The release workflow opens submission issues in `getpaseo/plugins` with a classic personal access token that has the `public_repo` scope, stored as the `REGISTRY_TOKEN` secret and passed only to the step that submits.
`GITHUB_TOKEN` cannot open issues in another repository, and a fine-grained token cannot write to a public repository its owner does not own.
The cost is that a leaked token can write to every public repository its owner can write to, and that the token has to be replaced by hand when it expires.
In return, the issues open as the token's owner, which keeps the registry's `submittedBy` right.
