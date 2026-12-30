package rodnik_test

import (
	"fmt"
	"go/ast"
	"go/parser"
	"go/token"
	"io/fs"
	"path/filepath"
	"strconv"
	"strings"
	"testing"
)

// FT-001-AC-013. The only production edge between these modules is
// Tree -> Access, through the public participation and permission operations.
func checkImports(file string, src any) error {
	f, err := parser.ParseFile(token.NewFileSet(), file, src, 0)
	if err != nil {
		return err
	}
	module, _, _ := strings.Cut(filepath.ToSlash(file), "/")
	for _, imp := range f.Imports {
		path, _ := strconv.Unquote(imp.Path.Value)
		if !strings.HasPrefix(path, "rodnik/") || strings.HasPrefix(path, "rodnik/"+module+"/") {
			continue
		}
		if module != "tree" || path != "rodnik/access" {
			return fmt.Errorf("%s: forbidden import %s. Only tree → access participation and permission operations (ForTreeRead, CheckNameEdit) are permitted", file, path)
		}
		name := "access"
		if imp.Name != nil {
			name = imp.Name.Name
		}
		if name == "." || name == "_" {
			return fmt.Errorf("%s: use named access.ForTreeRead or access.ForTreeStart and JoinNewTree", file)
		}
		ast.Inspect(f, func(n ast.Node) bool {
			sel, ok := n.(*ast.SelectorExpr)
			if !ok {
				return true
			}
			if id, ok := sel.X.(*ast.Ident); ok && id.Name == name {
				switch sel.Sel.Name {
				case "Service", "ErrSession", "ErrTreeAccess", "Participation", "CardFacts", "ErrApprovalRequired", "ErrAlreadyMember", "ErrInvitationInvalidRequest", "InvitationErrorStatus":
				default:
					err = fmt.Errorf("%s: do not access %s directly. Use public operations such as access.Service.ForTreeRead and CheckNameEdit", file, sel.Sel.Name)
				}
			}
			return err == nil
		})
	}
	return err
}

func TestModuleImportsFT001AC013(t *testing.T) {
	for _, root := range []string{"access", "tree"} {
		err := filepath.WalkDir(root, func(path string, d fs.DirEntry, err error) error {
			if err != nil {
				return err
			}
			if !d.IsDir() && strings.HasSuffix(path, ".go") && !strings.HasSuffix(path, "_test.go") {
				return checkImports(path, nil)
			}
			return nil
		})
		if err != nil {
			t.Error(err)
		}
	}
	for _, src := range []string{`package tree; import "rodnik/access/internal/accounts"`, `package tree; import a "rodnik/access"; var x = a.New`} {
		err := checkImports("tree/bad.go", src)
		if err == nil || !strings.Contains(err.Error(), "tree/bad.go") || !strings.Contains(err.Error(), "ForTreeRead") {
			t.Fatalf("missing diagnostic: %v", err)
		}
		t.Log(err)
	}
}
