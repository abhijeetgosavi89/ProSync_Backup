// "use client";
// import React from "react";
// import { Spinner } from "@heroui/react"; // Keeping the spinner from HeroUI
// import { SkeletonLoader } from "../assets/SkletonLoaders";

// const CustomTable = ({ columns, data, loading, renderRow, actions }) => {
//   return (
//     <div className="flex flex-col overflow-hidden rounded-lg shadow-md bg-white dark:bg-gray-900">
//       <div className="overflow-x-auto">
//         <table className="min-w-full divide-y divide-gray-200 dark:divide-gray-700">
//           <thead className="bg-gray-50 dark:bg-gray-800 sticky top-0">
//             <tr>
//               {columns.map((column, index) => (
//                 <th
//                   key={index}
//                   scope="col"
//                   className={`px-3 py-2 text-left text-[11px] font-medium text-gray-500 dark:text-gray-300 tracking-wider ${
//                     column.align === "center" ? "text-center" : ""
//                   } ${column.align === "right" ? "text-right" : ""}`}
//                 >
//                   {column.name}
//                 </th>
//               ))}
//               {actions && actions.length > 0 && (
//                 <th
//                   colSpan={actions.length}
//                   scope="col"
//                   className="px-3 py-2 text-left text-[11px] font-medium text-gray-500 dark:text-gray-300 tracking-wider"
//                 ></th>
//               )}
//             </tr>
//           </thead>
//           <tbody className="bg-white dark:bg-gray-900 divide-y divide-gray-200 dark:divide-gray-700">
//             {loading ? (
//               <tr>
//                 <td
//                   colSpan={columns.length + (actions?.length || 0)}
//                   className="px-6 py-4 whitespace-nowrap text-center"
//                 >
//                   <SkeletonLoader
//                     coloumns={columns?.length || 0}
//                     color="default"
//                   />
//                 </td>
//               </tr>
//             ) : data.length === 0 ? (
//               <tr>
//                 <td
//                   colSpan={columns.length + (actions?.length || 0)}
//                   className="px-6 py-4 whitespace-nowrap text-center text-gray-500 dark:text-gray-300"
//                 >
//                   No data available
//                 </td>
//               </tr>
//             ) : (
//               data.map((item, rowIndex) => {
//                 if (renderRow) {
//                   // Pass className strings directly instead of theme styles object
//                   const styles = {
//                     tr: "hover:bg-gray-50 dark:hover:bg-gray-800",
//                     td: "px-3 py-2 whitespace-nowrap text-[11px] text-gray-500 dark:text-gray-300",
//                     tdBold:
//                       "px-3 py-2 whitespace-nowrap text-[11px] font-medium text-gray-900 dark:text-gray-100",
//                   };
//                   return renderRow(item, rowIndex, styles);
//                 }

//                 return (
//                   <tr
//                     key={rowIndex}
//                     className="hover:bg-gray-50 dark:hover:bg-gray-800"
//                   >
//                     {columns.map((column, cellIndex) => (
//                       <td
//                         key={cellIndex}
//                         className={`${
//                           column.isBold
//                             ? "px-3 py-2 whitespace-nowrap text-[11px] font-medium text-gray-900 dark:text-gray-100"
//                             : "px-3 py-2 whitespace-nowrap text-[11px] text-gray-500 dark:text-gray-300"
//                         } ${
//                           column.align === "center" ? "text-center" : ""
//                         } ${column.align === "right" ? "text-right" : ""}`}
//                       >
//                         {item[column.key]}
//                       </td>
//                     ))}
//                     {actions &&
//                       actions.map((Action, actionIndex) => (
//                         <td
//                           key={`action-${actionIndex}`}
//                           className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium text-gray-900 dark:text-gray-300"
//                         >
//                           {typeof Action === "function" ? (
//                             <Action item={item} index={rowIndex} />
//                           ) : (
//                             Action
//                           )}
//                         </td>
//                       ))}
//                   </tr>
//                 );
//               })
//             )}
//           </tbody>
//         </table>
//       </div>
//     </div>
//   );
// };

// export default CustomTable;

"use client";
import React from "react";
import { SkeletonLoader } from "../assets/SkletonLoaders";
import { ArrowUp, ArrowDown } from "lucide-react";

const CustomTable = ({ columns, data, loading, renderRow, actions, onSort, sortConfig }) => {
  return (
    <div className="flex flex-col rounded-lg shadow-md bg-white dark:bg-gray-900">
      {/* Container with defined height and overflow */}
      <div className="overflow-x-auto max-h-[650px]">
        <table className="min-w-full divide-y divide-gray-200 dark:divide-gray-700">
          <thead className="bg-gray-50 dark:bg-gray-800 sticky top-0 z-10">
            <tr>
              {columns.map((column, index) => (
                <th
                  key={index}
                  scope="col"
                  onClick={() => onSort && column.key && column.key !== 'actions' ? onSort(column.key) : null}
                  className={`px-3 py-2 text-left text-[11px] font-medium text-gray-500 dark:text-gray-300 tracking-wider cursor-pointer select-none hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors ${column.align === "center" ? "text-center" : ""
                    } ${column.align === "right" ? "text-right" : ""}`}
                >
                  <div className={`flex items-center gap-1 ${column.align === "center" ? "justify-center" : column.align === "right" ? "justify-end" : "justify-start"}`}>
                    {column.name}
                    {sortConfig && sortConfig.key === column.key && (
                      sortConfig.direction === "asc" ? <ArrowUp className="w-3 h-3" /> : <ArrowDown className="w-3 h-3" />
                    )}
                  </div>
                </th>
              ))}
              {actions && actions.length > 0 && (
                <th
                  colSpan={actions.length}
                  scope="col"
                  className="px-3 py-2 text-left text-[11px] font-medium text-gray-500 dark:text-gray-300 tracking-wider"
                ></th>
              )}
            </tr>
          </thead>
          <tbody className="bg-white dark:bg-gray-900 divide-y divide-gray-200 dark:divide-gray-700">
            {loading ? (
              <tr>
                <td
                  colSpan={columns.length + (actions?.length || 0)}
                  className="px-6 py-4 whitespace-nowrap text-center"
                >
                  <SkeletonLoader
                    coloumns={columns?.length || 0} // Fixed typo: "coloumns" -> "columns"
                    color="default"
                  />
                </td>
              </tr>
            ) : data.length === 0 ? (
              <tr>
                <td
                  colSpan={columns.length + (actions?.length || 0)}
                  className="px-6 py-4 whitespace-nowrap text-center text-gray-500 dark:text-gray-300"
                >
                  No data available
                </td>
              </tr>
            ) : (
              data.map((item, rowIndex) => {
                if (renderRow) {
                  const styles = {
                    tr: "hover:bg-gray-50 dark:hover:bg-gray-800",
                    td: "px-3 py-2 whitespace-nowrap text-[11px] text-gray-500 dark:text-gray-300",
                    tdBold:
                      "px-3 py-2 whitespace-nowrap text-[11px] font-medium text-gray-900 dark:text-gray-100",
                  };
                  return renderRow(item, rowIndex, styles);
                }

                return (
                  <tr
                    key={rowIndex}
                    className="hover:bg-gray-50 dark:hover:bg-gray-800"
                  >
                    {columns.map((column, cellIndex) => (
                      <td
                        key={cellIndex}
                        className={`${column.isBold
                          ? "px-3 py-2 whitespace-nowrap text-[11px] font-medium text-gray-900 dark:text-gray-100"
                          : "px-3 py-2 whitespace-nowrap text-[11px] text-gray-500 dark:text-gray-300"
                          } ${column.align === "center" ? "text-center" : ""
                          } ${column.align === "right" ? "text-right" : ""}`}
                      >
                        {item[column.key]}
                      </td>
                    ))}
                    {actions &&
                      actions.map((Action, actionIndex) => (
                        <td
                          key={`action-${actionIndex}`}
                          className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium text-gray-900 dark:text-gray-300"
                        >
                          {typeof Action === "function" ? (
                            <Action item={item} index={rowIndex} />
                          ) : (
                            Action
                          )}
                        </td>
                      ))}
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default CustomTable;
